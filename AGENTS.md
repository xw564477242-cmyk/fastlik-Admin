# FastLink Admin — Agent Rules（开工前必读）

## 开工强制入口

1. 先读治理总表（单一事实源）：`../fastlink-prime-wallet/docs/governance/project-master-summary.md`
2. 以顶部当前基线块为准，生成基线引用块（版本、已完成成果、已锁边界），再开始改动。
3. 继承已完成成果、拦截重复任务；成果只追加写回总表并升级基线。

## 当前基线：BASE-V1.5-20261105

已完成：UAT 部署（fastlink-admin-uat，worker.js 已放行 UAT 白名单与 -uat 身份后缀）、CORS 真实域名、会话 TTL（Admin 43200s）。

## 已锁边界

- 环境白名单与身份校验规则不得回退；新增环境须同步 worker.js 与 build-cloudflare.sh。
- 密钥/生产参数/客户数据不得写入仓库；环境严格隔离，生产变更须人工批准。
- 不得把 PLANNED/NOT_VERIFIED 报告为已完成；失败门禁不得伪造证据绕过。

交接须含任务 ID、基线版本/Commit、变更范围、测试证据、剩余风险、回滚方式、下一责任人。
