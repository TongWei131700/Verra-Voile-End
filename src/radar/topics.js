const releases = entries => entries.map(([name, repo]) =>
  [name, 'https://github.com/' + repo + '/releases.atom'])

const topics = {
  agent: { name: 'AI Agent', table: 'agent_radar_reports',
    communityTags: ['ai', 'agents'],
    packages: ['@mastra/core', '@modelcontextprotocol/sdk', '@openai/agents', 'ai'],
    focus: 'Agent Harness、Context Engineering、工具協定、Agent 執行與評估。' },
  frontend: { name: '前端', table: 'frontend_radar_reports',
    focus: '瀏覽器與 Web 平台、前端框架、建置工具、效能、無障礙與開發體驗。Angular 及其專屬生態更新不在追蹤範圍。',
    communityTags: ['webdev', 'frontend'],
    packages: ['react', 'vue', 'svelte', 'next', 'vite', 'astro'],
    terms: ['React', 'Vue.js', 'Svelte', 'Next.js', 'Web Platform', 'Vite'],
    feeds: [['web.dev', 'https://web.dev/feed.xml'], ...releases([
      ['React', 'facebook/react'], ['Vue', 'vuejs/core'], ['Svelte', 'sveltejs/svelte'],
      ['Next.js', 'vercel/next.js'], ['Vite', 'vitejs/vite'],
      ['Astro', 'withastro/astro'],
    ])] },
  node: { name: 'Node.js', table: 'node_radar_reports',
    focus: 'Node.js runtime、LTS、相容性、伺服器效能與維護性，涵蓋 Express、Fastify、NestJS、Koa、Hono、AdonisJS、hapi。',
    communityTags: ['node', 'nodejs'],
    packages: ['express', 'fastify', '@nestjs/core', 'koa', 'hono', '@adonisjs/core', '@hapi/hapi'],
    terms: ['Node.js', 'Express.js', 'Fastify', 'NestJS', 'Koa', 'Hono', 'AdonisJS', 'hapi framework'],
    feeds: [['Node.js', 'https://nodejs.org/en/feed/blog.xml'], ...releases([
      ['Express', 'expressjs/express'], ['Fastify', 'fastify/fastify'], ['NestJS', 'nestjs/nest'],
      ['Koa', 'koajs/koa'], ['Hono', 'honojs/hono'], ['AdonisJS', 'adonisjs/core'], ['hapi', 'hapijs/hapi'],
    ])] },
}

function getTopic(key = 'agent') {
  if (!Object.hasOwn(topics, key)) throw new Error('未知雷達主題：' + key)
  return topics[key]
}

module.exports = { topics, getTopic }
