const base = process.argv[2] || 'https://europewedding.cn'
const categories = [
  'crawled-venues', 'crawled-photographers', 'crawled-florists',
  'crawled-dresses', 'crawled-wedding-teams', 'crawled-travel-attractions', 'wine',
]

async function check(category) {
  try {
    const response = await fetch(new URL('/api/products/' + category, base), {
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    const body = await response.json()
    const products = category === 'wine' ? body.data?.products : body.data
    if (body.success !== true || !Array.isArray(products) || !products.length) {
      throw new Error('商品为空或响应格式不正确')
    }
    console.log(category, products.length)
  } catch (error) {
    console.error(category, error.message)
    process.exitCode = 1
  }
}

Promise.all(categories.map(check))
