// 完整設定範例請見 `uptime.config.full.ts`

// Don't edit this line
import { MaintenanceConfig, MonitorTarget, PageConfig, WorkerConfig } from './types/config'
import { createEmailCallbacks } from './custom/notify'

// 每個網站都會從這些地區各檢查一次。
// 同一個網站可能只在部分地區故障（policies.cotpear.com 就曾在北美回 200、在歐洲與亞洲回 500），
// 只從單一地點檢查會誤判為正常。
const regions = [
  { id: 'apac', name: '亞太', checkProxy: 'worker://apac' },
  { id: 'weur', name: '歐洲', checkProxy: 'worker://weur' },
]

const sites: (Omit<MonitorTarget, 'method'> & { group: string })[] = [
  {
    id: 'www-cotpear-com',
    group: '首頁 - www.cotpear.com',
    name: '首頁',
    target: 'https://www.cotpear.com/',
    tooltip: 'Cotpear 主頁',
    statusPageLink: 'https://www.cotpear.com/',
    expectedCodes: [200],
    responseKeyword: 'Cotpear',
  },
  {
    id: 'go-cotpear-com',
    group: '短連結服務 - go.cotpear.com',
    name: '短連結服務',
    // 不存在的短連結，服務正常時會回傳自訂的 404 頁面
    target: 'https://go.cotpear.com/status',
    tooltip: '短連結服務(非公用服務)',
    expectedCodes: [404],
    responseKeyword: 'Error 404',
  },
  {
    id: 'policies-cotpear-com',
    group: 'Cotpear 隱私權與政策 - policies.cotpear.com',
    name: 'Cotpear 隱私權與政策',
    target: 'https://policies.cotpear.com/',
    tooltip: 'Cotpear 隱私權與政策',
    statusPageLink: 'https://policies.cotpear.com/',
    expectedCodes: [200],
    responseKeyword: 'Cotpear 隱私權與條款',
  },
]

const pageConfig: PageConfig = {
  title: 'Cotpear Status Page',
  links: [{ link: 'https://www.cotpear.com/', label: 'Cotpear' }],
  logo: '/cotpear-logo.png',
  favicon: '/cotpear-favicon.png',
  group: Object.fromEntries(
    sites.map((site) => [site.group, regions.map((region) => `${site.id}-${region.id}`)])
  ),
}

// 維護時段，範例請見 `uptime.config.full.ts`
const maintenances: MaintenanceConfig[] = []

const workerConfig: WorkerConfig = {
  monitors: sites.flatMap(({ group, ...site }) =>
    regions.map((region) => ({
      ...site,
      id: `${site.id}-${region.id}`,
      name: `${site.name}（${region.name}）`,
      method: 'GET',
      checkProxy: region.checkProxy,
    }))
  ).concat({
    // 暫時的 SMTP 測試項目，一定會失敗，測試後移除
    id: 'smtp-test',
    name: '通知信測試（請忽略）',
    method: 'GET',
    target: 'https://www.cotpear.com/',
    expectedCodes: [599],
  } as any),
  // SMTP 通知信，帳號密碼設定在 Cloudflare Worker 的 Secrets，請見 `SETUP.zh-TW.md`
  callbacks: createEmailCallbacks({
    gracePeriod: 2, // 連續故障 2 分鐘才寄信
    timeZone: 'Asia/Taipei',
    statusPageUrl: 'https://status.cotpear.com',
    maintenances,
  }),
}

// Don't edit this line
export { maintenances, pageConfig, workerConfig }
