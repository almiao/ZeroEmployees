# 配置化资料页清单

状态：V0.6 当前基线
范围：`aftersales-v1` C01 至 C14

## 原则

- 所有 case 使用同一个 `CaseSpec`，工作台固定展示客户、订单、物流、服务记录、服务手册等资料分区；缺失分区显示为空，不创建 case 专属页面。
- case 只声明 `MaterialRef.component + data`。前端按 component 选择通用 renderer，不接受 `templateId`、`initialView` 或 case HTML。
- `order_detail` 只读取当前 case 的 `orders`；其他资料只读取自己的 `data`，禁止跨资料拼接或从产品名、case ID 猜字段。
- 客户主动提交的照片、截图和文档仍是标准 `EvidenceItem`，通过 `disclosure.channel = "customer"` 与 `turn` 控制客户 AI 的披露回合。

## 通用组件

| component | 固定用途 | renderer |
|---|---|---|
| `order_detail` | 订单与多订单详情 | order |
| `product_page` | 商品与包装清单 | product |
| `firmware_update` | 固件状态与更新记录 | record |
| `reship_ticket` | 补发单与补发历史 | order |
| `repair_report` | 检测、维修与报价记录 | record |
| `logistics` | 物流轨迹与签收 | order |
| `account_devices` | 账号、绑定与活跃设备 | record |
| `device_screen` | 设备端页面或错误状态 | record |
| `price_protection` | 价保申请与退款 | order |
| `telemetry` | 电池、安全与遥测 | record |
| `diagnostic_report` | 设备与企业诊断 | record |
| `enterprise_console` | MDM、库存与批量执行结果 | record |
| `service_advisory` | 服务公告与适用条件 | record |
| `livestream` | 直播预约与页面状态 | record |

旧的 `aftersales-ui-mobile.html`、`x7-product-page.html` 和 `case-materials-library.html` 仅是产品设计稿，不进入生产运行时，也不是 case 资料源。
