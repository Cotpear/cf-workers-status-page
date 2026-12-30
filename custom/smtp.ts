// Minimal SMTP client for Cloudflare Workers, built on `cloudflare:sockets`.
// Port 465 uses implicit TLS, any other port (e.g. 587) uses STARTTLS.
// Cloudflare blocks outbound port 25.

export type SmtpConfig = {
  host: string
  port: number
  username: string
  password: string
  from: string
  to: string[]
}

const TIMEOUT_MS = 20000
const encoder = new TextEncoder()

function base64(text: string): string {
  let binary = ''
  encoder.encode(text).forEach((byte) => (binary += String.fromCharCode(byte)))
  return btoa(binary)
}

// RFC 2047: an encoded word is at most 75 chars and must not split a character
function encodeHeader(text: string): string {
  const words: string[] = []
  let chunk = ''
  for (const char of text.replace(/[\r\n]+/g, ' ')) {
    if (encoder.encode(chunk + char).length > 45) {
      words.push(chunk)
      chunk = ''
    }
    chunk += char
  }
  words.push(chunk)
  return words.map((word) => `=?UTF-8?B?${base64(word)}?=`).join('\r\n ')
}

export function buildMessage(config: SmtpConfig, subject: string, body: string): string {
  const domain = config.from.split('@')[1]
  return [
    `From: ${encodeHeader('Cotpear Status')} <${config.from}>`,
    `To: ${config.to.map((address) => `<${address}>`).join(',\r\n ')}`,
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64(body).replace(/.{76}(?=.)/g, '$&\r\n'),
  ].join('\r\n')
}

export async function sendMail(config: SmtpConfig, subject: string, body: string): Promise<void> {
  for (const address of [config.from, ...config.to]) {
    if (!/^[^\s<>@]+@[^\s<>@]+$/.test(address))
      throw new Error('Invalid email address in SMTP settings')
  }

  const { connect } = await import(/* webpackIgnore: true */ 'cloudflare:sockets')
  const implicitTls = config.port === 465
  let socket = connect(
    { hostname: config.host, port: config.port },
    { secureTransport: implicitTls ? 'on' : 'starttls', allowHalfOpen: false }
  )
  let reader = socket.readable.getReader()
  let writer = socket.writable.getWriter()
  let decoder = new TextDecoder()
  let buffer = ''

  // Read one (possibly multi-line) reply and check its code.
  // `step` is used in errors instead of the command, which may contain credentials.
  const expect = async (code: number, step: string): Promise<string> => {
    const lines: string[] = []
    while (true) {
      const newline = buffer.indexOf('\n')
      if (newline === -1) {
        const { value, done } = await reader.read()
        if (done) throw new Error(`SMTP connection closed during ${step}`)
        buffer += decoder.decode(value, { stream: true })
        continue
      }
      const line = buffer.slice(0, newline).trimEnd()
      buffer = buffer.slice(newline + 1)
      lines.push(line)
      if (/^\d{3}(?!-)/.test(line)) break
    }
    if (!lines[lines.length - 1].startsWith(String(code))) {
      throw new Error(`SMTP ${step} failed: ${lines.join(' ')}`)
    }
    return lines.join('\n')
  }
  const command = async (line: string, code: number, step: string) => {
    await writer.write(encoder.encode(line + '\r\n'))
    return expect(code, step)
  }

  const session = async () => {
    const hello = `EHLO ${config.from.split('@')[1]}`
    await expect(220, 'greeting')
    let capabilities = await command(hello, 250, 'EHLO')

    if (!implicitTls) {
      await command('STARTTLS', 220, 'STARTTLS')
      reader.releaseLock()
      writer.releaseLock()
      socket = socket.startTls()
      reader = socket.readable.getReader()
      writer = socket.writable.getWriter()
      decoder = new TextDecoder()
      buffer = ''
      capabilities = await command(hello, 250, 'EHLO')
    }

    if (/^250[- ]AUTH\b.*\bPLAIN\b/im.test(capabilities)) {
      await command(`AUTH PLAIN ${base64(`\0${config.username}\0${config.password}`)}`, 235, 'AUTH')
    } else {
      await command('AUTH LOGIN', 334, 'AUTH')
      await command(base64(config.username), 334, 'AUTH username')
      await command(base64(config.password), 235, 'AUTH password')
    }

    await command(`MAIL FROM:<${config.from}>`, 250, 'MAIL FROM')
    for (const address of config.to) await command(`RCPT TO:<${address}>`, 250, 'RCPT TO')
    await command('DATA', 354, 'DATA')
    // The body is base64, so no line can start with a dot
    await command(buildMessage(config, subject, body) + '\r\n.', 250, 'message')
    // The message is accepted at this point, so a failing QUIT doesn't matter
    await writer.write(encoder.encode('QUIT\r\n')).catch(() => {})
  }

  const running = session()
  running.catch(() => {}) // may still reject after the timeout has won the race
  try {
    await Promise.race([
      running,
      new Promise((_, reject) => setTimeout(() => reject(new Error('SMTP timed out')), TIMEOUT_MS)),
    ])
  } finally {
    // Not awaited: closing can hang on a dead connection
    socket.close().catch(() => {})
  }
}
