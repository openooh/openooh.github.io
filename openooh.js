// ─── Where content comes from ────────────────────────────────────────────────
// On localhost the pages are read from your local repo checkouts (via serve.py).
// Anywhere else they're read from raw.githubusercontent.com.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const RAW = 'https://raw.githubusercontent.com/openooh';
const GH = 'https://github.com/openooh';
const BRANCH = 'main';
// Feedback on the specification is collected in this GitHub discussion
const FEEDBACK = 'https://github.com/orgs/openooh/discussions/2';

// Docsify shows "404" for an empty file and skips its hooks, so an empty draft
// could never show its "not written yet" note. An empty but successful response
// is passed on as a single space instead.
for (const prop of ['response', 'responseText']) {
  const d = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, prop);
  Object.defineProperty(XMLHttpRequest.prototype, prop, {
    configurable: true,
    get() { const t = d.get.call(this); return this.status === 200 && t === '' ? ' ' : t; },
  });
}

// ─── Route map: sidebar route → source file ─────────────────────────────────
// Optional `from` / `to` = heading text: show only that part of the file
// (from the `from` heading up to, but not including, the `to` heading).
// `title` = name shown if the file is still empty, with a "not written yet" note.
const SP = 'signage-properties';
const SPEC = name => ({ repo: SP, file: `specifications/${name}/${name}.md` });
// Draft scopes, one folder each under specifications/drafts
const DRAFT = (name, file = name) => ({ repo: SP, file: `specifications/drafts/${name}/${file}.md`, title: name });
const ROUTES = {
  '/':                            { repo: '.github', file: 'profile/README.md' },

  '/signage-properties/readme':   { repo: SP, file: 'README.md' },

  '/spec/medium':                 SPEC('medium'),
  '/spec/asset':                  SPEC('asset'),
  '/spec/shape':                  SPEC('shape'),
  '/spec/dimensions':             SPEC('dimensions'),
  '/spec/visibility':             SPEC('visibility'),
  '/spec/venue':                  SPEC('venue'),
  '/spec/location':               SPEC('location'),
  '/spec/descriptors':            SPEC('descriptors'),
  '/spec/hours':                  SPEC('hours'),
  '/spec/attachments':            SPEC('attachments'),
  '/spec/ids':                    SPEC('ids'),

  '/registry/asset-aliases':      { repo: SP, file: 'registries/asset-aliases.md' },
  '/registry/size-classes':       { repo: SP, file: 'registries/size-classes.md' },

  '/draft/contentspecs':          DRAFT('contentspecs'),
  '/draft/capabilities':          DRAFT('capabilities', 'cababilities'),
  '/draft/prohibitions':          DRAFT('prohibitions'),
  '/draft/grouping':              DRAFT('grouping'),
  '/draft/layouts':               DRAFT('layouts'),

  '/venue-taxonomy/readme':       { repo: 'venue-taxonomy', file: 'README.md' },
  '/venue-taxonomy/1.2':          { repo: 'venue-taxonomy', file: 'specification-1.2.md' },
  '/venue-taxonomy/1.1':          { repo: 'venue-taxonomy', file: 'specification-1.1.md' },
  '/venue-taxonomy/1.0':          { repo: 'venue-taxonomy', file: 'specification-1.0.md' },
};

// Each repo's media folder. Obsidian ![[embeds]] are looked up here, and any
// image that fails to load at its written path is retried here by filename.
const MEDIA = {
  '.github':            'profile/media/',
  'signage-properties': '_img/',
  'venue-taxonomy':     '_repo-media/',
};

// ─── URL helpers ─────────────────────────────────────────────────────────────
const repoBase = repo => LOCAL ? `${location.origin}/src/${repo}/` : `${RAW}/${repo}/${BRANCH}/`;
const fileUrl = s => repoBase(s.repo) + encodeURI(s.file);
const mediaUrl = (repo, name) => repoBase(repo) + (MEDIA[repo] || '') + encodeURI(name);
// Where a link to a file with no route of its own should go
const linkUrl = s => LOCAL ? fileUrl(s) : `${GH}/${s.repo}/blob/${BRANCH}/${encodeURI(s.file)}`;

// Links between whole files that have their own route stay inside the site
const ROUTE_BY_URL = Object.fromEntries(
  Object.entries(ROUTES).filter(([, s]) => s.repo && !s.from && !s.to).map(([r, s]) => [linkUrl(s), r])
);

// Absolute links to github.com/openooh that have a page here stay inside the site:
// the org page, a repo root (its README) or a file under blob/ or tree/
const ROUTE_BY_GH = Object.fromEntries(
  Object.entries(ROUTES).filter(([, s]) => s.repo && !s.from && !s.to).map(([r, s]) => [`${s.repo}/${s.file}`, r])
);
const GH_LINK = /^https?:\/\/(?:www\.)?github\.com\/openooh(?:\/([^/?#]+)(?:\/(?:blob|tree)\/[^/?#]+\/([^?#]+))?)?\/?(?:#(.*))?$/i;
function ghRoute(u) {
  const m = u.match(GH_LINK);
  if (!m) return null;
  const [, repo, file, hash] = m;
  let path;
  try { path = repo ? `${repo}/${decodeURIComponent(file || 'README.md').replace(/\/$/, '')}` : '.github/profile/README.md'; }
  catch (e) { return null; }
  const route = ROUTE_BY_GH[path] || ROUTE_BY_GH[`${path}/README.md`];
  return route ? route + (hash ? `?id=${hash}` : '') : null;
}

// ─── Markdown transforms ─────────────────────────────────────────────────────
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function slice(md, from, to) {
  if (!from && !to) return md;
  const lines = md.split('\n');
  const find = (h, start = 0) => lines.findIndex(
    (l, i) => i >= start && new RegExp(`^#{1,6}\\s+${esc(h)}\\s*$`).test(l)
  );
  const a = from ? find(from) : 0;
  if (a < 0) return `> ⚠️ Section "${from}" not found in source file.`;
  const b = to ? find(to, a + 1) : -1;
  return lines.slice(a, b < 0 ? undefined : b).join('\n');
}

// Docsify reads "#x" as a route, so anchors become "/route?id=x"
const routeOf = src => Object.keys(ROUTES).find(r => ROUTES[r] === src);

function rewrite(md, src) {
  const base = fileUrl(src);
  const here = routeOf(src);
  const isRel = u => !/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(u);
  return md
    // a bare "<" before a digit (e.g. "<11 metres") stops later emphasis on the line rendering
    .replace(/<(?=\d)/g, '&lt;')
    // Obsidian embeds ![[file.png]] or ![[file.png|300]] → standard image
    .replace(/!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, (_, f) => `![](${mediaUrl(src.repo, f.trim())})`)
    // relative Markdown images
    .replace(/(!\[[^\]]*\]\()([^)\s]+)/g, (m, pre, u) => isRel(u) ? pre + new URL(u, base).href : m)
    // relative <img src="">
    .replace(/(<img[^>]*\ssrc=["'])([^"']+)/g, (m, pre, u) => isRel(u) ? pre + new URL(u, base).href : m)
    // relative links → site route if one exists, otherwise the file itself
    // (images are already absolute by now, so this also covers a link wrapped around an image)
    .replace(/(\]\()([^)\s]+)/g, (m, pre, u) => {
      if (u.startsWith('#') && !u.startsWith('#/')) return here ? `${pre}${here}?id=${u.slice(1)}` : m;
      const gh = ghRoute(u);
      if (gh) return pre + gh;
      if (!isRel(u)) return m;
      const [path, hash] = u.split('#');
      const abs = new URL(path, LOCAL ? base : linkUrl(src)).href;
      const route = ROUTE_BY_URL[abs];
      if (route) return pre + route + (hash ? `?id=${hash}` : '');
      return pre + abs + (hash ? '#' + hash : '');
    });
}

// ─── Image path repair ───────────────────────────────────────────────────────
// Before rendering, check each image from our sources; if it isn't at its
// written path, use the same filename in the repo's media folder (like Obsidian).
const fileName = u => { const n = u.split('/').pop(); try { return decodeURIComponent(n); } catch (e) { return n; } };
const probes = new Map();
const exists = url => {
  if (!probes.has(url)) {
    probes.set(url, fetch(url, { method: 'HEAD', cache: 'no-store' }).then(r => r.ok, () => false));
  }
  return probes.get(url);
};
const IMG_RE = /(!\[[^\]]*\]\(|<img[^>]*\ssrc=["'])([^)\s"']+)/g;

async function fixImages(md, src) {
  const ours = u => u.startsWith(location.origin + '/src/') || u.startsWith(RAW + '/');
  const urls = [...new Set([...md.matchAll(IMG_RE)].map(m => m[2]).filter(ours))];
  const swap = {};
  await Promise.all(urls.map(async u => {
    if (await exists(u)) return;
    const alt = mediaUrl(src.repo, fileName(u));
    if (alt !== u && await exists(alt)) swap[u] = alt;
  }));
  return md.replace(IMG_RE, (m, pre, u) => pre + (swap[u] || u));
}

function openoohPlugin(hook, vm) {
  hook.beforeEach((md, next) => {
    const src = ROUTES[vm.route.path];
    if (!src) return next(md);
    if (src.title && !md.trim()) return next(`# ${src.title}\n\n> This draft hasn't been written yet.`);
    fixImages(rewrite(slice(md, src.from, src.to), src), src).then(next, () => next(md));
  });
  hook.mounted(() => {
    // Mobile: the sidebar header shows the current page and expands into the menu
    const sidebar = document.querySelector('.sidebar');
    const head = sidebar.querySelector(':scope > h1');
    const cur = Object.assign(document.createElement('button'), { className: 'nav-current', type: 'button' });
    cur.setAttribute('aria-expanded', 'false');
    cur.addEventListener('click', () => setNav(!document.body.classList.contains('nav-open')));
    head.append(cur);
    const backdrop = Object.assign(document.createElement('div'), { className: 'nav-backdrop' });
    backdrop.addEventListener('click', () => setNav(false));
    sidebar.before(backdrop); // same stacking context as the sidebar, so it sits beneath it
    sidebar.addEventListener('click', e => { if (e.target.closest('.sidebar-nav a')) setNav(false); });
    window.addEventListener('hashchange', () => setNav(false));

    // Footer: open the current page's source on GitHub
    const footer = Object.assign(document.createElement('footer'), { className: 'page-footer' });
    footer.innerHTML = `<div class="inner">
      <a class="gh-link" target="_blank" rel="noopener"><i class="ti ti-brand-github"></i>Open in GitHub</a>
      <span class="cta-note">This specification is open for comment</span>
      <a class="cta" href="${FEEDBACK}" target="_blank" rel="noopener"><i class="ti ti-message-circle"></i>Give feedback</a>
    </div>
    <div class="credit">Made with <a href="https://docsify.js.org" target="_blank" rel="noopener">Docsify</a></div>`;
    document.body.append(footer);

    // Right-hand "On this page" panel (wide screens only)
    const toc = Object.assign(document.createElement('nav'), { className: 'page-toc' });
    toc.setAttribute('aria-label', 'On this page');
    toc.addEventListener('click', e => {
      const a = e.target.closest('a[data-target]');
      if (!a) return;
      e.preventDefault();
      const el = document.getElementById(a.dataset.target);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replaceState(null, '', a.getAttribute('href'));
    });
    document.body.append(toc);
    window.addEventListener('scroll', spyToc, { passive: true });
    window.addEventListener('resize', spyToc, { passive: true });
  });

  hook.doneEach(() => {
    updateChrome(vm.route.path);
    // Docsify sets its own title on each page, so ours is set after it
    document.title = pageTitle(vm.route.path);
    setTimeout(() => { document.title = pageTitle(vm.route.path); });
    countPage(vm.route.path);
    stackTables();
    markChangeRows();
    buildToc(vm.route);
    renderMermaid();
    renderAlerts();

    // Image that still can't load → visible "missing image" tag
    document.querySelectorAll('.markdown-section img').forEach(img => {
      const flag = () => {
        const tag = Object.assign(document.createElement('span'),
          { className: 'missing-image', textContent: `missing image: ${fileName(img.src)}` });
        img.replaceWith(tag);
      };
      img.addEventListener('error', flag, { once: true });
      if (img.complete && img.naturalWidth === 0 && img.src) flag();
    });
  });
}

// ─── Page chrome ─────────────────────────────────────────────────────────────
function setNav(open) {
  document.body.classList.toggle('nav-open', open);
  const cur = document.querySelector('.nav-current');
  if (cur) cur.setAttribute('aria-expanded', String(open));
}

// Mobile header label (group + page) and the footer's GitHub link
function updateChrome(path) {
  const a = [...document.querySelectorAll('.sidebar-nav a')].find(a => a.getAttribute('href') === '#' + path);
  const cur = document.querySelector('.nav-current');
  if (cur) {
    // Small label: the GitHub repo the page comes from ("openooh/signage-properties"),
    // or just "openooh" for the organisation's own pages
    const src = ROUTES[path] || {};
    const repo = src.repo || (/^\/draft\//.test(path) ? SP : '.github');
    const where = repo === '.github' ? 'openooh' : `openooh/${repo}`;
    const page = a ? a.textContent.trim() : 'Menu';
    cur.innerHTML = `<span class="nav-text"><span class="nav-crumb">${where}</span>` +
      `<span class="nav-page">${a ? a.innerHTML : page}</span></span>` +
      `<span class="nav-go"><i class="ti ti-chevron-down"></i></span>`;
    cur.title = 'Browse pages';
    cur.setAttribute('aria-label', `${page}. Browse pages`);
  }
  const note = document.querySelector('.page-footer .cta-note');
  if (note) note.hidden = !(ROUTES[path] && ROUTES[path].repo === SP);
  const link = document.querySelector('.page-footer .gh-link');
  if (link) {
    const src = ROUTES[path];
    link.href = !src || !src.repo ? `${GH}/${SP}`
      : src.repo === '.github' ? GH
      : `${GH}/${src.repo}/blob/${BRANCH}/${encodeURI(src.file)}`;
  }
}

// Browser tab title, e.g. "Venue Specification | OpenOOH - Signage Properties"
const TITLE_WORDS = { ids: 'IDs', contentspecs: 'Content Specs' };
const titleCase = t => TITLE_WORDS[t] || t.replace(/\b[a-z]/g, c => c.toUpperCase());
function pageTitle(path) {
  const [, kind, name = ''] = path.split('/');
  const words = titleCase(name.replace(/-/g, ' '));
  const sp = 'OpenOOH - Signage Properties', vt = 'OpenOOH - Venue Taxonomy 1.x';
  if (path === '/') return 'OpenOOH';
  if (kind === 'spec') return `${words} Specification | ${sp}`;
  if (kind === 'registry') return `${words} Registry | ${sp}`;
  if (kind === 'draft') return `${words} (Draft) | ${sp}`;
  if (path === '/signage-properties/readme') return `Overview | ${sp}`;
  if (path === '/venue-taxonomy/readme') return `Overview | ${vt}`;
  if (kind === 'venue-taxonomy') return `Specification ${name} | OpenOOH - Venue Taxonomy`;
  return 'OpenOOH';
}

// Page views (GoatCounter). Docsify changes page with "#/" addresses, which
// GoatCounter can't see, so each page is counted here once it has rendered.
// GoatCounter ignores localhost, so local testing isn't counted.
let lastCounted = null;
function countPage(path) {
  if (path === lastCounted) return;
  const send = () => {
    if (path === lastCounted || !(window.goatcounter && goatcounter.count)) return;
    lastCounted = path;
    goatcounter.count({ path, title: pageTitle(path) });
  };
  if (window.goatcounter && goatcounter.count) return send();
  // The script loads after the first page, so count that page once it arrives
  const s = document.querySelector('script[data-goatcounter]');
  if (s) s.addEventListener('load', send, { once: true });
}

// Rows whose description starts with a bold change flag are tinted:
// "Deprecated in v…" red, "Renamed in v2" amber, "Added in v2" green
const CHANGE_FLAGS = [
  [/^Deprecated in v[\d.]+$/, 'row-deprecated'],
  [/^Renamed in v\d+(\.\d+)*$/, 'row-renamed'],
  [/^Added in v\d+(\.\d+)*$/, 'row-added'],
];
function markChangeRows() {
  document.querySelectorAll('.markdown-section tbody tr').forEach(tr => {
    for (const td of tr.children) {
      const strong = td.querySelector('strong');
      if (!strong || !td.textContent.trim().startsWith(strong.textContent.trim())) continue;
      const hit = CHANGE_FLAGS.find(([re]) => re.test(strong.textContent.trim()));
      if (hit) { tr.classList.add('change-row', hit[1]); break; }
    }
  });
}

// ─── On this page ────────────────────────────────────────────────────────────
// Lists the page's headings in a right-hand panel on wide screens. The page
// title (a first # heading) is left out. Some pages use # for their sections,
// so indents are relative to the page's top section level.
let tocTargets = [];

function buildToc(route) {
  const toc = document.querySelector('.page-toc');
  if (!toc) return;
  let heads = [...document.querySelectorAll('.markdown-section :is(h1, h2, h3)')];
  if (heads[0] && heads[0].tagName === 'H1') heads = heads.slice(1);
  heads = heads.filter(el => el.id);
  const top = Math.min(...heads.map(el => +el.tagName[1]));
  const items = heads.map(el => ({ el, level: Math.min(+el.tagName[1] - top, 1), text: el.textContent.trim() }));
  tocTargets = items.map(i => i.el);
  toc.hidden = items.length < 2;
  document.body.classList.toggle('has-toc', !toc.hidden);
  const html = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  toc.innerHTML = `<p class="toc-title">On this page</p><ul>` + items.map(i =>
    `<li class="toc-l${i.level}"><a href="#${route.path}?id=${i.el.id}" data-target="${i.el.id}">${html(i.text)}</a></li>`
  ).join('') + '</ul>';
  spyToc();
}

// Highlights the section being read, and keeps it in view in the panel
function spyToc() {
  const toc = document.querySelector('.page-toc');
  if (!toc || toc.hidden) return;
  let current = -1;
  tocTargets.forEach((el, i) => { if (el.getBoundingClientRect().top <= 120) current = i; });
  const links = toc.querySelectorAll('a');
  links.forEach((a, i) => a.classList.toggle('active', i === current));
  const a = links[current];
  if (a) {
    const box = toc.getBoundingClientRect(), r = a.getBoundingClientRect();
    if (r.top < box.top + 40 || r.bottom > box.bottom - 8) toc.scrollTop += r.top - box.top - box.height / 2;
  }
}

// Tables with 3+ columns stack into cards on small screens; each cell is labelled with its column
function stackTables() {
  document.querySelectorAll('.markdown-section table').forEach(t => {
    const heads = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    if (heads.length < 3) return;
    t.classList.add('stack');
    t.querySelectorAll('tbody tr').forEach(tr =>
      [...tr.children].forEach((td, i) => { if (heads[i]) td.dataset.label = heads[i]; }));
  });
}

// ─── Docsify config ──────────────────────────────────────────────────────────
const alias = { '/.*/_sidebar.md': '/_sidebar.md' };
for (const [route, src] of Object.entries(ROUTES)) alias[route] = fileUrl(src);

const currentTheme = () => document.documentElement.getAttribute('data-theme');

// GitHub alerts: a blockquote starting with [!NOTE], [!TIP], [!IMPORTANT],
// [!WARNING] or [!CAUTION] gets a coloured style and an icon title, as on GitHub.
const ALERT_ICONS = {
  note: 'info-circle', tip: 'bulb', important: 'message-report',
  warning: 'alert-triangle', caution: 'alert-octagon',
};
function renderAlerts() {
  document.querySelectorAll('.markdown-section blockquote').forEach(bq => {
    const p = bq.querySelector(':scope > p:first-child');
    const m = p && p.innerHTML.match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(<br\s*\/?>)?\s*/i);
    if (!m) return;
    const type = m[1].toLowerCase();
    p.innerHTML = p.innerHTML.slice(m[0].length);
    if (!p.innerHTML.trim()) p.remove();
    const title = Object.assign(document.createElement('p'), { className: 'alert-title' });
    title.innerHTML = `<i class="ti ti-${ALERT_ICONS[type]}"></i>${type[0].toUpperCase() + type.slice(1)}`;
    bq.classList.add('alert', `alert-${type}`);
    bq.prepend(title);
  });
}

// Render ```mermaid blocks (GitHub does this natively); re-render on theme change
function renderMermaid(rerender = false) {
  if (!window.mermaid) return;
  mermaid.initialize({ startOnLoad: false, theme: currentTheme() === 'dark' ? 'dark' : 'default' });
  const nodes = [...document.querySelectorAll('.markdown-section .mermaid')];
  nodes.forEach(el => {
    if (!el.dataset.src) el.dataset.src = el.textContent;
    else if (rerender) { el.removeAttribute('data-processed'); el.textContent = el.dataset.src; }
  });
  if (nodes.length) mermaid.run({ nodes });
}

window.$docsify = {
  markdown: {
    renderer: {
      code(code, lang) {
        if (lang === 'mermaid') return `<div class="mermaid">${code.replace(/</g, '&lt;')}</div>`;
        return this.origin.code.apply(this, arguments);
      },
    },
  },
  name: `<img class="brand-logo" src="${mediaUrl('.github', 'openooh.jpg')}" alt=""><span class="brand-name">OpenOOH</span>`,
  nameLink: '#/',
  loadSidebar: true,
  auto2top: true,
  alias,
  plugins: [openoohPlugin],
};
