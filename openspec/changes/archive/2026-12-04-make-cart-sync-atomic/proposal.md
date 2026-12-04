# Proposal

## Why

购物车同步会先删除已保存的商品。如果插入新清单时发生数据库写入错误，用户会收到同步失败的响应，但随后刷新页面时也无法找回原先选中的商品。

## What Changes

- 同步失败时保留之前保存的完整购物车。

## Capabilities

### Modified Capabilities

- `wedding-cart` 增加同步写入失败场景。

## Impact

影响后端购物车同步路由及其接口测试。
