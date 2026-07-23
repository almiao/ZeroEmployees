# 配置化页面需求盘点

状态：V0.6 页面基线  
盘点范围：`aftersales-v1` C01 至 C12  
原则：页面是通用模板，case 只配置 `templateId`、`initialView` 和结构化字段；照片与视频关键帧不在本清单内。

## 结论

- 案例文档共声明 28 个 `S` 类确定性 UI。
- 现有 `aftersales-ui-mobile.html` 覆盖 3 个基础视图：订单详情、固件失败主屏、补件单。
- 现有 `x7-product-page.html` 是产品手册与商品核验模板，不单独计入 28 个证据页。
- 新增 `case-materials-library.html` 覆盖其余 25 个视图。
- 页面归并为 7 类配置组件：商城、设备账号、固件、售后履约、安全遥测、企业运营、维修政策。

## 需求与模板映射

| 案例素材 | 页面需求 | 模板 | 初始视图 |
|---|---|---|---|
| C01-S01 | 订单详情 | `aftersales-mobile` | `order` |
| C02-S01 | X7 配对报错 | `case-materials-library` | `pairing_error` |
| C02-S02 | 旧 Air 我的配件 | `case-materials-library` | `accessories` |
| C02-S03 | Buds 连接成功 | `case-materials-library` | `connected` |
| C03-S01 | 固件更新失败 | `aftersales-mobile` | `fw` |
| C03-S02 | 设备电量详情 | `case-materials-library` | `device_power` |
| C03-S03 | 更新日志摘要 | `case-materials-library` | `firmware_log` |
| C03-S04 | 更新成功 | `case-materials-library` | `firmware_success` |
| C04-S01 | Buds 原订单详情 | `case-materials-library` | `commerce_order` |
| C04-S02 | Buds 当前商品页 | `case-materials-library` | `buds_product` |
| C04-S03 | 价保退款凭证 | `case-materials-library` | `price_protection` |
| C05-S01 | 待出库补件单 | `aftersales-mobile` | `rs` |
| C06-S01 | 原机后续在线记录 | `case-materials-library` | `account_activity` |
| C07-S01 | 订单与批次卡片 | `case-materials-library` | `order_batch` |
| C08-S01 | 电池遥测摘要 | `case-materials-library` | `battery_telemetry` |
| C09-S01 | 企业设备诊断 | `case-materials-library` | `device_diagnostics` |
| C09-S02 | 预约直播页 | `case-materials-library` | `livestream_booking` |
| C09-S03 | 推流测试报告 | `case-materials-library` | `stream_test` |
| C10-S01 | 库存 App 报错 | `case-materials-library` | `inventory_error` |
| C10-S02 | MDM 配置对比 | `case-materials-library` | `mdm_compare` |
| C10-S03 | 基带自检摘要 | `case-materials-library` | `baseband_check` |
| C10-S04 | 试点与全量结果 | `case-materials-library` | `rollout_result` |
| C11-S01 | 双订单列表 | `case-materials-library` | `multi_order` |
| C11-S02 | 新机关于本机 | `case-materials-library` | `about_device` |
| C11-S03 | 补发配件确认 | `case-materials-library` | `reship_confirm` |
| C12-S01 | 维修检测报告 | `case-materials-library` | `repair_report` |
| C12-S02 | 批次服务公告 | `case-materials-library` | `service_advisory` |
| C12-S03 | 保外报价与撤销 | `case-materials-library` | `quote_history` |

## 配置字段缺口

原 `MaterialComponent` 只有订单、商品、固件、补件、维修、物流、账号，缺少以下业务语义，需补齐：

- `device_screen`：蓝牙、配件详情、关于本机、库存 App。
- `price_protection`：价保申请与退款凭证。
- `telemetry`：电池温度、循环和健康趋势。
- `diagnostic_report`：设备诊断、基带自检、推流测试。
- `enterprise_console`：MDM 配置和批量下发结果。
- `service_advisory`：批次服务公告与适用条件。
- `livestream`：公开预约直播页。

照片、显微图、仓库视频关键帧继续使用 `EvidenceItem.image`，不伪装成配置化后台页面。
