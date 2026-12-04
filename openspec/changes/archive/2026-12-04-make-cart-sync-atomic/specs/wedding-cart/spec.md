# Spec Delta

## MODIFIED Requirements

### Requirement: 全量同步当前身份的购物车

购物车服务 SHALL 接受 `POST /api/cart/sync` 的 JSON 对象，以 `items` 数组作为当前身份的完整商品清单。

#### Scenario: 用新的商品清单覆盖旧清单

- **WHEN** 该用户原有商品 A，提交仅含商品 B 的 `items` 数组，其中携带 `categoryId`、`productId`、`nameEn`、`qty` 和 `specs`
- **THEN** 成功响应为 HTTP 200 和 `success: true`，随后读取时仅返回 B，所提交的字段分别对应 `category_id`、`product_id`、`name_en`、`qty` 和 `specs`

#### Scenario: 清空自己的购物车

- **WHEN** 有效身份提交 `{"items":[]}` 并同步成功
- **THEN** 随后读取其购物车得到空数组，其他用户原有的商品仍可由各自账户读取

#### Scenario: 拒绝结构错误的快照

- **WHEN** 已认证的客户端提交的 JSON 对象缺少 `items` 或其值不是数组
- **THEN** 接口返回 HTTP 400 和 `success: false`，当前购物车保留原有商品

#### Scenario: 写入新清单失败

- **WHEN** 有效身份同步新清单时数据库写入失败
- **THEN** 接口 SHALL 返回 HTTP 500、`success: false` 和消息 `服务器内部错误`，随后读取时仍返回原有清单
