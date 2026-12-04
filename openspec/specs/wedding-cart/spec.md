# wedding-cart Specification

## Purpose

婚礼商城的客户端通过购物车接口保存、恢复和清空已选商品。这份规格约定登录用户和访客的身份范围、读取结果、全量同步的输入，以及请求无效时客户端收到的响应。

## Requirements

### Requirement: 读取当前身份的已选婚礼商品

购物车服务 SHALL 接受已登录用户和访客的有效 Bearer 令牌，并通过 `GET /api/cart` 返回该身份的已选商品。

#### Scenario: 登录用户读取已有商品

- **WHEN** 登录用户用有效令牌读取购物车，其中已有一件商品
- **THEN** 接口返回 HTTP 200、`success: true` 和 `data` 数组，商品包含 `category_id`、`product_id`、`name`、`name_en`、`price`、`unit`、`image`、`qty` 和 `specs`

#### Scenario: 访客读取空购物车

- **WHEN** 新访客用有效令牌读取自己的购物车
- **THEN** 接口返回 HTTP 200、`success: true` 和空的 `data` 数组

#### Scenario: 缺少有效凭据

- **WHEN** 客户端调用 `GET /api/cart` 或 `POST /api/cart/sync` 时缺少 Bearer 令牌，或令牌已过期
- **THEN** 接口返回 HTTP 401 和 `success: false`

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
