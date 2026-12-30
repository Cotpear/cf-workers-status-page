import { Callbacks, MaintenanceConfig, MonitorTarget } from '../types/config'
import { sendMail, SmtpConfig } from './smtp'

type NotifyOptions = {
  // Only notify when a monitor stays down for this many minutes
  gracePeriod: number
  timeZone: string
  statusPageUrl: string
  maintenances: MaintenanceConfig[]
}

// SMTP settings are Worker secrets, set by `smtp_override.tf`
function getSmtpConfig(env: any): SmtpConfig | null {
  const { SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, SMTP_FROM, SMTP_TO } = env
  if (!SMTP_HOST || !SMTP_USERNAME || !SMTP_PASSWORD || !SMTP_TO) return null
  return {
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 465),
    username: SMTP_USERNAME,
    password: SMTP_PASSWORD,
    from: SMTP_FROM || SMTP_USERNAME,
    to: SMTP_TO.split(',')
      .map((address: string) => address.trim())
      .filter(Boolean),
  }
}

export function createEmailCallbacks(options: NotifyOptions): Callbacks {
  const graceSeconds = options.gracePeriod * 60

  const inMaintenance = (monitor: MonitorTarget, time: number) =>
    options.maintenances.some(
      (m) =>
        m.monitors?.includes(monitor.id) &&
        time * 1000 >= new Date(m.start).getTime() &&
        (!m.end || time * 1000 <= new Date(m.end).getTime())
    )

  const format = (time: number) =>
    new Intl.DateTimeFormat('zh-TW', {
      dateStyle: 'medium',
      timeStyle: 'short',
      hour12: false,
      timeZone: options.timeZone,
    }).format(new Date(time * 1000))

  const notify = async (env: any, monitor: MonitorTarget, subject: string, lines: string[]) => {
    const config = getSmtpConfig(env)
    if (!config) {
      console.log('SMTP secrets not set, skipping email')
      return
    }
    const body = [...lines, `網址：${monitor.target}`, '', `狀態頁：${options.statusPageUrl}`].join(
      '\n'
    )
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await sendMail(config, subject, body)
        console.log(`Email sent: ${subject}`)
        return
      } catch (e) {
        console.log(`Error sending email (attempt ${attempt}): ${e}`)
      }
    }
  }

  return {
    // Called on every check while a monitor is down: send once, when the grace period is met
    onIncident: async (env, monitor, start, now, reason) => {
      const downFor = now - start
      // Checks run once a minute, allow 30 seconds of drift
      if (downFor < graceSeconds - 30 || downFor >= graceSeconds + 30) return
      if (inMaintenance(monitor, now)) return
      await notify(env, monitor, `🔴 ${monitor.name} 故障`, [
        `${monitor.name} 目前無法正常運作。`,
        `開始時間：${format(start)}`,
        `原因：${reason || '不明'}`,
      ])
    },
    // Only send the recovery email if the matching failure email was due
    onStatusChange: async (env, monitor, isUp, start, now) => {
      if (!isUp || now - start < graceSeconds + 30) return
      if (inMaintenance(monitor, now)) return
      await notify(env, monitor, `✅ ${monitor.name} 已恢復`, [
        `${monitor.name} 已恢復正常。`,
        `故障時間：${format(start)} 至 ${format(now)}（約 ${Math.round((now - start) / 60)} 分鐘）`,
      ])
    },
  }
}
