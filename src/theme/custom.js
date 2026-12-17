// subux.dev site profile, loaded by Subux as a module on every page.

// Returning visitors may still run the service worker and cache of the earlier
// Qwik builds; remove both.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const registration of registrations) {
        if (registration.active?.scriptURL.endsWith('service-worker.js')) {
          registration.unregister().catch(console.error)
        }
      }
    })
    .catch(console.error)
}
if ('caches' in window) {
  caches
    .keys()
    .then((keys) => {
      const stale = keys.find((key) => key.startsWith('QwikBuild'))
      if (stale) caches.delete(stale).catch(console.error)
    })
    .catch(console.error)
}

// Tabs keep their query-string address (/?tab=tech). The theme's own links
// (/tech/) remain for visitors without JavaScript.
for (const tab of document.querySelectorAll('a.tab-link[data-tab-id]')) {
  tab.setAttribute('href', `/?tab=${tab.dataset.tabId}`)
}

// Subux 0.3 does not expose frontmatter tags in the generated pages.
const slugOf = (path) => decodeURI(path).replace(/^\/|\/$/g, '')

function tagsFor(posts, path) {
  const slug = slugOf(path)
  return new Set(Object.hasOwn(posts, slug) ? posts[slug] : [])
}

function addTags(container, tab, tags) {
  const group = document.createElement('span')
  group.className = 'post-tags'
  for (const tag of tags) {
    const link = document.createElement('a')
    link.href = '/?' + new URLSearchParams({ tab, tag })
    link.textContent = '#' + tag
    group.append(link)
  }
  container.append(group)
}

function setupTagFilter(panel, posts) {
  const tab = panel.dataset.tabPanel
  const list = panel.querySelector('.articles')
  if (!list || !posts) return

  const counts = new Map()
  const rows = new Map()
  for (const link of list.querySelectorAll('a.article-link')) {
    const tags = tagsFor(posts, link.pathname)
    const row = link.closest('li')
    rows.set(row, tags)
    if (tags.size) addTags(row, tab, tags)
    for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  if (!counts.size) return

  const filters = document.createElement('div')
  filters.className = 'tag-filters'
  filters.setAttribute('role', 'group')
  filters.setAttribute('aria-label', '태그별로 보기')
  const sorted = [...counts].sort((a, b) => b[1] - a[1])
  for (const [tag, count] of [['', rows.size], ...sorted]) {
    const button = document.createElement('button')
    button.type = 'button'
    button.value = tag
    const total = document.createElement('span')
    total.textContent = count
    button.append(tag || '전체', ' ', total)
    filters.append(button)
  }
  list.before(filters)

  function restore() {
    const tag = new URLSearchParams(location.search).get('tag')
    const active = counts.has(tag) ? tag : ''
    for (const button of filters.children) {
      button.setAttribute('aria-pressed', String(button.value === active))
    }
    for (const [row, tags] of rows) {
      row.hidden = !!active && !tags.has(active)
    }
    for (const year of list.children) {
      year.hidden = !year.querySelector('li:not([hidden])')
    }
  }

  filters.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button || button.matches('[aria-pressed="true"]')) return
    const url = new URL(location.href)
    url.searchParams.set('tab', tab)
    if (button.value) url.searchParams.set('tag', button.value)
    else url.searchParams.delete('tag')
    history.pushState(null, '', url)
    restore()
  })
  restore()
  return restore
}

async function loadTags() {
  const header = document.querySelector('.article-header')
  const panels = document.querySelectorAll('[data-tab-panel]')
  if (!header && !panels.length) return
  const filters = []
  if (panels.length) {
    const restore = () => filters.forEach((update) => update())
    window.addEventListener('popstate', restore)
    // Subux pushes the tab URL on document click, preserving other parameters.
    window.addEventListener('click', (event) => {
      if (!event.defaultPrevented || !event.target.closest('a.tab-link')) return
      const url = new URL(location.href)
      if (url.searchParams.has('tag')) {
        url.searchParams.delete('tag')
        history.replaceState(history.state, '', url)
      }
      restore()
    })
  }

  const response = await fetch('/article-tags.json')
  if (!response.ok) return
  const collections = await response.json()
  if (header) {
    for (const [tab, posts] of Object.entries(collections)) {
      const tags = tagsFor(posts, location.pathname)
      if (tags.size) addTags(header, tab, tags)
    }
  }
  for (const panel of panels) {
    const update = setupTagFilter(panel, collections[panel.dataset.tabPanel])
    if (update) filters.push(update)
  }
}

const tagsReady = loadTags().catch(console.error)

// Mermaid diagrams are authored as fenced code blocks. Claim them before the
// theme's own loader runs (it runs after this module), so they render once,
// with this site's Mermaid version and colors.
const MERMAID =
  'https://cdn.jsdelivr.net/npm/mermaid@12.1.0/dist/mermaid.esm.min.mjs'
const mermaidBlocks = Array.from(
  document.querySelectorAll('.article-content pre > code.language-mermaid'),
)
for (const block of mermaidBlocks) {
  block.classList.replace('language-mermaid', 'language-mermaid-source')
}

const renderMermaid = async () => {
  if (mermaidBlocks.length === 0) return

  const { default: mermaid } = await import(MERMAID)

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    layout: 'dagre',
    look: 'classic',
    themeVariables: {
      background: '#ffffff',
      primaryColor: '#eff6ff',
      primaryBorderColor: '#2563eb',
      primaryTextColor: '#0f172a',
      secondaryColor: '#ecfdf5',
      secondaryBorderColor: '#059669',
      tertiaryColor: '#fff7ed',
      tertiaryBorderColor: '#f97316',
      lineColor: '#2563eb',
      fontFamily:
        'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    },
  })

  const nodes = []
  for (const block of mermaidBlocks) {
    const pre = block.parentElement
    if (!pre?.isConnected) continue

    const diagram = document.createElement('div')
    diagram.className = 'mermaid'
    diagram.textContent = block.textContent ?? ''
    pre.replaceWith(diagram)
    nodes.push(diagram)
  }
  if (nodes.length === 0) return

  await mermaid.run({ nodes })

  for (const node of nodes) {
    const svg = node.querySelector('svg')
    const [, , width] = svg?.getAttribute('viewBox')?.split(/\s+/) ?? []
    const intrinsicWidth = Number.parseFloat(width ?? '')

    if (svg && Number.isFinite(intrinsicWidth) && intrinsicWidth > 0) {
      // Keep diagrams readable on narrow screens; the container handles overflow.
      svg.setAttribute('width', String(Math.ceil(intrinsicWidth)))
      svg.style.maxWidth = 'none'
    }
  }
}

Promise.all([tagsReady, renderMermaid()])
  .catch(console.error)
  .finally(() => {
    // Lets automated checks know when the page has settled.
    document.documentElement.dataset.profileReady = 'true'
  })
