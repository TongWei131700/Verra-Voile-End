const { load } = require('cheerio')
const { getTopic } = require('./topics')

const DAY = 86_400_000
const TERMS = ['AI Agent', 'Agent Harness', 'Context Engineering', 'Agentic', 'MCP', 'Evals']
const GITHUB_TERMS = ['ai-agent', 'agent harness', 'mcp', 'agent workflow']
const TOPIC = /\b(?:agents?|agentic|harness(?:es)?|context engineering|mcp|model context protocol|evals?|tool (?:use|calling)|ai sdk|workflows?)\b/i
const TECHNICAL = /\b(?:launch\w*|releas\w*|introduc\w*|architectur\w*|protocol\w*|framework\w*|sdk|api|memory|orchestrat\w*|harness\w*|engineering|eval\w*|runtime|sandbox\w*|tool (?:use|calling)|support\w*)\b/i
const NOISE = /\b(?:bug fixes only|patch release|funding round|series [a-e] funding|raises? \$|sponsored)\b/i
const DATE_LABEL = /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?) \d{1,2}, \d{4}\b/i

function plain(value = '', max = 700) {
  return load(String(value)).text().replace(/\s+/g, ' ').trim().slice(0, max)
}

function webUrl(value, base) {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value, base)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? url.href : null
  } catch {
    return null
  }
}

function params(base, values) {
  return base + '?' + new URLSearchParams(values)
}

function parseOfficial(body, url, section) {
  const $ = load(body, section ? {} : { xml: true })
  if (!section) {
    if (!$('rss, feed, RDF').length) throw new Error('無法識別 RSS / Atom 格式')
    return $('item, entry').toArray().map(entry => {
      const node = $(entry)
      const link = node.children('link[rel="alternate"], link:not([rel])').first()
      return {
        title: plain(node.children('title').first().text(), 200),
        url: webUrl(link.attr('href') || link.text().trim(), url),
        published: node.children('pubDate, published, date').first().text()
          || node.children('updated').first().text(),
        description: plain(node.children('description, summary, content').first().text()),
      }
    })
  }

  const articles = []
  for (const link of $('a[href]').toArray()) {
    const anchor = $(link)
    const href = webUrl(anchor.attr('href'), url)
    if (!href || new URL(href).origin !== new URL(url).origin
      || !new URL(href).pathname.startsWith(section)) continue
    const heading = anchor.find('h2, h3, h4').first().add(anchor.closest('h2, h3, h4')).first()
    if (!heading.length) continue
    for (let card = heading, depth = 0; card.length && depth < 6; card = card.parent(), depth++) {
      if (card.find('h2, h3, h4').length > 1) break
      const published = card.find('time').first().attr('datetime') || card.text().match(DATE_LABEL)?.[0]
      if (!published) continue
      articles.push({ title: plain(heading.text(), 200), url: href, published,
        description: plain(card.find('p').toArray().map(p => $(p).text()).join(' ')) })
      break
    }
  }
  if (!articles.length) throw new Error('官方列表未找到可辨識日期的文章')
  return articles
}

function starGain(repo, baseline, cutoff, now) {
  const at = Date.parse(baseline?.windowEnd)
  const previous = baseline?.githubObservations?.[repo.id]
  if (!Number.isFinite(at) || Math.abs(at - cutoff) > DAY / 2
    || at >= now || !Number.isInteger(previous)) return null
  return repo.stargazers_count - previous
}

function mergeCandidates(items) {
  const merged = new Map()
  for (const candidate of items) {
    const url = new URL(candidate.url)
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) {
      if (/^utm_/i.test(key)) url.searchParams.delete(key)
    }
    const key = url.hostname.toLowerCase() + url.pathname.replace(/\/$/, '') + url.search
    const previous = merged.get(key)
    if (previous) {
      for (const evidence of candidate.evidence) {
        if (!previous.evidence.some(entry => entry.source === evidence.source && entry.url === evidence.url)) previous.evidence.push(evidence)
      }
      if (candidate.description.length > previous.description.length) previous.description = candidate.description
    } else {
      merged.set(key, candidate)
    }
  }
  return [...merged.values()]
}

async function ingestRadar({ now = new Date(), baseline, githubToken = process.env.GITHUB_TOKEN,
  fetchImpl = fetch, topic = 'agent' } = {}) {
  const profile = getTopic(topic)
  const cutoff = +now - 7 * DAY
  const recent = value => Date.parse(value) >= cutoff && Date.parse(value) <= +now
  const githubObservations = {}
  const errors = []
  let successfulQueries = 0

  async function request(source, url, transform, { headers, json = false } = {}) {
    try {
      const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(12_000) })
      if (!response.ok) {
        const isGithub = source.startsWith('GitHub /')
        const limited = response.status === 429 || (response.status === 403
          && (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')))
        if (isGithub && limited) throw new Error('GitHub 搜尋已限流（HTTP ' + response.status + '）')
        throw new Error('HTTP ' + response.status)
      }
      const result = transform(await (json ? response.json() : response.text()))
      successfulQueries++
      return result
    } catch (error) {
      errors.push({ source, message: error.message })
      return []
    }
  }

  const anonymousTerm = { agent: 'ai-agent', frontend: 'frontend', node: 'nodejs' }[topic]
  const githubTerms = githubToken ? (profile.terms?.slice(0, 4) ?? GITHUB_TERMS) : [anonymousTerm]
  const github = githubTerms.flatMap(term => ['created', 'pushed'].map(activity => {
    const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'Weekly-Agent-Radar' }
    if (githubToken) headers.Authorization = 'Bearer ' + githubToken
    const query = '"' + term + '" in:name,description,topics fork:false archived:false stars:>=50 '
      + activity + ':>=' + new Date(cutoff).toISOString().slice(0, 10)
    return request('GitHub / ' + term + ' / ' + activity,
      params('https://api.github.com/search/repositories', { q: query, sort: 'stars', per_page: 40 }), data => {
        if (!Array.isArray(data.items)) throw new Error('GitHub 回應缺少 items')
        if (data.incomplete_results) errors.push({ source: 'GitHub / ' + term + ' / ' + activity,
          message: 'GitHub 回傳部分搜尋結果' })
        return data.items.flatMap(repo => {
          const url = webUrl(repo.html_url)
          if (!url || !Number.isInteger(repo.id) || !Number.isInteger(repo.stargazers_count)) return []
          githubObservations[repo.id] = repo.stargazers_count
          const gain = starGain(repo, baseline, cutoff, +now)
          const isNew = recent(repo.created_at)
          const signal = gain >= 100 ? 'observed-star-growth'
            : isNew && repo.stargazers_count >= 100 ? 'new-repo-star-threshold' : null
          if (!signal || (!isNew && !recent(repo.pushed_at))) return []
          return [{ title: repo.full_name, url, description: plain(repo.description ?? ''),
            evidence: [{ source: 'GitHub', url, date: isNew ? repo.created_at : repo.pushed_at,
              signal, stars: repo.stargazers_count, observedStarGain: gain,
              baselineAt: gain === null ? null : baseline.windowEnd }] }]
        })
      }, { headers, json: true })
  }))

  const hn = (profile.terms ?? TERMS).flatMap(term => ['points>50', 'num_comments>=40'].map(threshold =>
    request('Hacker News / ' + term + ' / ' + threshold,
      params('https://hn.algolia.com/api/v1/search', { query: term, tags: 'story',
        numericFilters: 'created_at_i>=' + Math.ceil(cutoff / 1000) + ',' + threshold, hitsPerPage: 20 }),
      data => {
        if (!Array.isArray(data.hits)) throw new Error('Algolia 回應缺少 hits')
        return data.hits.flatMap(hit => {
          const title = plain(hit.title ?? '', 200)
          if (!title || !recent(hit.created_at) || !/^\d+$/.test(hit.objectID)
            || !(hit.points > 50 || hit.num_comments >= 40)) return []
          const discussion = 'https://news.ycombinator.com/item?id=' + hit.objectID
          return [{ title, url: webUrl(hit.url) ?? discussion, description: plain(hit.story_text ?? ''),
            evidence: [{ source: 'Hacker News', url: discussion, date: hit.created_at,
              points: hit.points ?? 0, comments: hit.num_comments ?? 0 }] }]
        })
      }, { json: true })))

  const official = (profile.feeds ?? [
    ['OpenAI', 'https://openai.com/news/rss.xml'],
    ['Google DeepMind', 'https://deepmind.google/blog/rss.xml'],
    ['Vercel', 'https://vercel.com/atom'],
    ['Vercel AI SDK', 'https://github.com/vercel/ai/releases.atom'],
    ['Anthropic Engineering', 'https://www.anthropic.com/engineering', '/engineering/'],
    ['Anthropic News', 'https://www.anthropic.com/news', '/news/'],
  ]).map(([source, url, section]) => request(source, url, body =>
    parseOfficial(body, url, section).flatMap(article => {
      const text = article.title + ' ' + article.description
      const sdkTitle = article.title.replace(/^@ai-sdk\//, '').replace(/^ai@/, 'AI SDK ')
      const sdkRelease = source === 'Vercel AI SDK'
        && /^(?:v|AI SDK )\d+\.\d+\.0$/.test(sdkTitle)
      if (!article.title || !article.url || !recent(article.published)
        || (topic === 'agent' && (NOISE.test(text) || (!sdkRelease && !(source !== 'Vercel AI SDK'
          && TOPIC.test(text) && TECHNICAL.test(text)))))
        || (profile.feeds && /(?:canary|nightly|\d-(?:alpha|beta|rc|next|pre|preview)\b)/i.test(article.title + ' ' + article.url))) return []
      return [{ title: article.title, url: article.url, description: article.description,
        evidence: [{ source, url: article.url, date: new Date(article.published).toISOString() }] }]
    })))

  const npm = profile.packages.map(name => request('npm Registry / ' + name,
    params('https://registry.npmjs.org/-/v1/search', { text: name, size: 25 }), data => {
      if (!Array.isArray(data.objects)) throw new Error('npm 回應缺少 objects')
      const item = data.objects.find(entry => entry.package?.name === name)?.package
      if (!item || !/^\d+\.\d+\.\d+$/.test(item.version) || !recent(item.date)) return []
      const url = 'https://www.npmjs.com/package/' + name + '/v/' + item.version
      return [{ title: name + ' ' + item.version, url, description: plain(item.description ?? ''),
        evidence: [{ source: 'npm Registry', signal: 'package-published', url, date: item.date }] }]
    }, { json: true }))

  const community = profile.communityTags.map(tag => request('DEV Community / ' + tag,
    params('https://dev.to/api/articles', { tag, top: 7, per_page: 20 }), data => {
      if (!Array.isArray(data)) throw new Error('DEV 回應格式無法辨識')
      return data.flatMap(post => {
        const url = webUrl(post.url)
        if (!url || !recent(post.published_at)
          || !(post.public_reactions_count >= 10 || post.comments_count >= 5)) return []
        const title = plain(post.title ?? '', 200)
        const description = plain(post.description ?? '')
        if (!title || (topic === 'agent' && !TOPIC.test(title + ' ' + description))) return []
        return [{ title, url, description, evidence: [{ source: 'DEV Community', url,
          date: post.published_at, points: post.public_reactions_count, comments: post.comments_count }] }]
      })
    }, { json: true, headers: { 'User-Agent': 'Weekly-Agent-Radar', Accept: 'application/json' } }))

  const results = (await Promise.all([...official, ...npm, ...hn, ...community, ...github])).flat()
  const candidates = mergeCandidates(results).filter(item => !NOISE.test(item.title))
  return { topic, windowStart: new Date(cutoff).toISOString(), windowEnd: now.toISOString(),
    successfulQueries, candidates, githubObservations, errors }
}

module.exports = { ingestRadar }
