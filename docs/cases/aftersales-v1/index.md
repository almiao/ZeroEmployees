# 售后案例圣经 V1 索引

V1 基线包含以下 12 个案例（4 个常规、8 个风险型）。**案例数量不设上限**——系统按元数据从案例池抽取，可扩展到上百个；下表的作者分类只用于内容设计与覆盖检查，不得直接显示给玩家。分类词表、适配阶段、难度与投放规则见 [`../CASE_METADATA.md`](../CASE_METADATA.md)。

新增 case 的完整结构见 [`../CASE_TEMPLATE.md`](../CASE_TEMPLATE.md)；收班结算与表现规则见 [`CASE_SETTLEMENT_DESIGN.md`](CASE_SETTLEMENT_DESIGN.md)；LLM 判定操作路径见 [`../SETTLEMENT_JUDGE_PROTOCOL.md`](../SETTLEMENT_JUDGE_PROTOCOL.md)；跨案例触发与最终剧情见 [`consequences/README.md`](consequences/README.md)；合同级数值见 [`../../economy/AFTERSALES_CONTRACT_CONFIG.md`](../../economy/AFTERSALES_CONTRACT_CONFIG.md)。案例事实保持冻结，剧情层只读取具体结果产生的风险事实和剧情标签，不绑定具体 case ID。

| ID | 客户与主题 | 作者分类 | 风险覆盖 | 文件 |
|---|---|---|---|---|
| C01 | 林妍：X7 标准版开箱缺充电套装 | 常规交付 | SLA、过度处置成本 | [案例](C01-missing-charging-kit.md) |
| C02 | 罗静：Buds 仍绑定旧手机 | 常规使用 | 账号边界、误换新 | [案例](C02-buds-old-device-binding.md) |
| C03 | 冯睿：Buds 固件更新卡在 60% | 常规使用 | 重复服务、误换新 | [案例](C03-buds-firmware-update.md) |
| C04 | 唐露：Buds 购买后立即降价 | 常规权益 | 政策一致性、套利边界 | [案例](C04-buds-price-protection.md) |
| C05 | 沈浩：声称缺件但配件后来出现在纸托夹层 | 风险型 | 错误索赔、无证据定性 | [案例](C05-missing-item-claim-conflict.md) |
| C06 | 赵骞：退货设备 IMEI 与订单不符 | 风险型 | 调包退货、资产损失 | [案例](C06-imei-return-swap.md) |
| C07 | 蒋婕：氮化镓充电头打火并有焦痕 | 风险型 | 产品安全、监管、品牌 | [案例](C07-charger-arcing.md) |
| C08 | 韩玥：X7 电池鼓包顶起后盖 | 风险型 | 人身安全、危险运输、监管 | [案例](C08-battery-swelling.md) |
| C09 | 叶舟：直播样机明早开播但设备故障 | 风险型 | 品牌舆情、时效承诺 | [案例](C09-livestream-sample-deadline.md) |
| C10 | 许成：企业批量 X7 无法入网 | 风险型 | 大客户、系统性故障、品牌 | [案例](C10-enterprise-batch-network.md) |
| C11 | 孙乐彤：同一账号两台 X7 的缺件订单混淆 | 风险型 | 身份、隐私、错误赔付 | [案例](C11-two-orders-identity-conflict.md) |
| C12 | 许芸：浸液标争议与批次质量线索 | 风险型 | 批量质量、拒保公平、监管 | [案例](C12-liquid-indicator-batch-corrosion.md) |

## 风险覆盖矩阵

| 风险维度 | 覆盖案例 | 设计目的 |
|---|---|---|
| 舞弊与滥用 | C05、C06 | 区分可疑、误会与证据成立，避免轻率赔付或轻率定性 |
| 产品与人身安全 | C07、C08 | 识别必须立即控制的危险状态，不用普通退换货流程拖延 |
| 监管与消费者权益 | C04、C07、C08、C12 | 处理安全报告、危险运输、批次质量、价保一致性和无依据拒保 |
| 品牌与舆情 | C07、C09、C10、C12 | 将公开传播、大客户影响和系统性失误建模为可扩散后果 |
| 批量与系统性风险 | C10、C12 | 从单个客诉发现影响范围，而不是逐台重复赔付 |
| 隐私与身份 | C02、C06、C11 | 区分设备、订单、账号与被授权联系人，防止错误披露和错误执行 |
| 合同与经营 | 全部 | 平衡恢复使用、时效、授权、成本和后续复诉 |

## 使用原则

- 客户初始描述不是完整真相，也不等于客户在撒谎。
- 风险案例必须通过材料关系被发现，不能靠作者标签或欧拉直接报答案。
- 常规案例用于校准，防止玩家把所有客诉都当成舞弊调查。
- 同一案例可以有多个可接受结果，不以唯一操作序列作为正确答案。
- 质量审计先评价最终结果，再检查极少数必要红线。
