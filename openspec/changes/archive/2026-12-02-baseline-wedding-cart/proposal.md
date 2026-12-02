# Proposal

## Why

客户端按完整商品清单同步购物车。接口维护者需要能核对清空的含义、两种身份的访问范围，以及读取和提交时使用的字段名。

## What Changes

为现有婚礼购物车建立可验证的行为基线，供后续修改及评审核对。

## Capabilities

### New Capabilities

- `wedding-cart` 涵盖当前身份的购物车读取、覆盖、清空和无效请求处理。

## Impact

本仓库依据 `src/routes/cart.js` 记录行为。前后端均以 `wedding-cart` 为能力名，共同约定 `GET /api/cart` 和 `POST /api/cart/sync`。
