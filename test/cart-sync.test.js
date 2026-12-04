const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { once } = require('node:events')
const { test } = require('node:test')
const express = require('express')
const jwt = require('jsonwebtoken')
const mysql = require('mysql2/promise')

// Point this at an isolated local MySQL instance with a schema-creation account.
const socketPath = process.env.CART_TEST_MYSQL_SOCKET

test('POST /api/cart/sync', { skip: !socketPath && 'Set CART_TEST_MYSQL_SOCKET for local MySQL integration tests' }, async (t) => {
  const database = 'cart_test_' + randomUUID().replaceAll('-', '')
  const options = { socketPath, user: 'root' }
  const admin = await mysql.createConnection(options)
  t.after(async () => {
    try {
      await admin.query('DROP DATABASE IF EXISTS ??', [database])
    } finally {
      await admin.end()
    }
  })
  await admin.query('CREATE DATABASE ??', [database])

  const pool = mysql.createPool({ ...options, database, connectionLimit: 2 })
  t.after(() => pool.end())
  await pool.query(`
    CREATE TABLE user_selected_products (
      user_id INT NOT NULL,
      category_id VARCHAR(50) NOT NULL,
      product_id VARCHAR(50) NOT NULL,
      name VARCHAR(200) NOT NULL,
      name_en VARCHAR(200) DEFAULT '',
      price INT NOT NULL DEFAULT 0,
      unit VARCHAR(10) DEFAULT '€',
      image VARCHAR(500) DEFAULT '',
      qty INT DEFAULT 1,
      specs VARCHAR(500) DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_user_product (user_id, category_id, product_id),
      INDEX idx_user_id (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `)

  // Load the actual router and auth middleware against the isolated test pool.
  const dbModule = require.resolve('../src/db')
  const previousModule = require.cache[dbModule]
  require.cache[dbModule] = { id: dbModule, filename: dbModule, loaded: true, exports: { pool } }
  const routerModule = require.resolve('../src/routes/cart')
  const app = express()
  app.use(express.json())
  try {
    app.use('/api/cart', require(routerModule))
  } finally {
    delete require.cache[routerModule]
    if (previousModule) require.cache[dbModule] = previousModule
    else delete require.cache[dbModule]
  }

  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  }))
  const cartUrl = 'http://127.0.0.1:' + server.address().port + '/api/cart'
  const secret = process.env.JWT_SECRET || 'verra-voile-secret-key-2026'

  async function request(userId, items) {
    const headers = { authorization: 'Bearer ' + jwt.sign({ userId }, secret) }
    if (items === undefined) return fetch(cartUrl, { headers })
    return fetch(cartUrl + '/sync', {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ items }),
    })
  }

  async function sync(userId, items) {
    const response = await request(userId, items)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { success: true, message: '同步成功' })
  }

  async function read(userId) {
    const response = await request(userId)
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.success, true)
    return body.data
  }

  const oldItem = { categoryId: 'floral', productId: 'old', name: '旧商品', qty: 2 }
  const newItem = {
    categoryId: 'floral', productId: 'new', name: '新商品', nameEn: 'New item',
    price: 120, unit: '€', image: '/new.jpg', qty: 3, specs: '白色',
  }

  await t.test('写入因唯一键冲突失败后仍可读回旧清单', async () => {
    await sync(101, [oldItem])
    const oldCart = await read(101)
    assert.equal(oldCart[0].product_id, oldItem.productId)
    const response = await request(101, [newItem, newItem])
    assert.equal(response.status, 500)
    assert.deepEqual(await response.json(), { success: false, message: '服务器内部错误' })
    assert.deepEqual(await read(101), oldCart)
  })

  await t.test('成功同步后只返回新清单', async () => {
    await sync(102, [oldItem])
    await sync(102, [newItem])
    assert.deepEqual(await read(102), [{
      category_id: 'floral', product_id: 'new', name: '新商品', name_en: 'New item',
      price: 120, unit: '€', image: '/new.jpg', qty: 3, specs: '白色',
    }])
  })

  await t.test('空数组清空当前购物车并保留其他用户的商品', async () => {
    await sync(103, [oldItem])
    await sync(104, [newItem])
    const otherCart = await read(104)
    await sync(103, [])
    assert.deepEqual(await read(103), [])
    assert.deepEqual(await read(104), otherCart)
  })
})
