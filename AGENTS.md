# 后端开发约定

本仓库提供 Express HTTP API 和 Socket.IO 服务。入口为 `src/index.js`，HTTP 路由位于 `src/routes/`，数据库初始化位于 `src/db.js`。婚礼策划 Agent 的执行协议、限额和测试见 [AGENT.md](AGENT.md)。项目技能索引见 [SKILLS.md](SKILLS.md)。

## 生产发布

在本仓库运行 `npm run deploy` 发布后端已提交的版本，命令会等待生产服务器返回验收结果。前后端一起上线时，从同级前端仓库运行 `npm run deploy`。数据库数据同步需要独立的操作授权。

## 按规格开发

使用 Node.js 22.20 或更高版本（推荐 Node.js 24）。运行 `npm ci` 安装仓库锁定的依赖，通过 `npm run spec -- <命令>` 使用 OpenSpec CLI。

1. 修改接口、Socket 事件或其他外部可观察行为前，先查看 `openspec/specs/` 的现行规格和 `openspec/changes/` 的活动变更。涉及前端时，同时核对前端的调用代码和对应规格，两仓共用同一变更名。
2. 有新需求或行为变化时，运行 `npm run spec -- new change <动词开头的短横线名称>`。用 `npm run spec -- instructions <artifact-id> --change <变更名>` 取得模板，依次编写提案、规格差异、设计和任务清单。在规格中写清受影响的请求、响应、错误或事件。每条要求以 SHALL 或 MUST 表述，并用 `WHEN` / `THEN` 描述可验证的场景。
3. 先运行 `npm run spec -- validate <变更名> --strict` 检查变更规格，再依据场景修改实现，验证正常和失败路径。修复实现以符合既有规格时，可直接引用对应场景。婚礼 Agent 的改动运行 `npm run test:agent`。纯内部重构无需新建规格，在 PR 中说明如何确认对外行为一致。
4. 运行 `npm run spec:check` 校验规格。变更实现、验证和任务清单完成后，运行 `npm run spec -- archive <变更名> --yes` 将差异合入现行规格，复核产生的规格并再次校验。

## CI 与 PR

每次 push 和 PR 均校验 OpenSpec 结构。PR 涉及业务代码时，随附现行规格或活动变更中对应的 `spec.md` 修改。若需求已由仓库内的规格覆盖，在 PR 正文单独一行引用真实路径。以下示例引用婚礼购物车规格。

```text
OpenSpec: openspec/specs/wedding-cart/spec.md
```

活动变更也可引用 `openspec/changes/<变更名>/specs/<能力名>/spec.md`。纯内部调整在 PR 正文单独一行写 `无行为变化: <实际理由>`，将占位符换成此次调整的具体说明。
