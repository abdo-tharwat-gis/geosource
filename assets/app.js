const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const categoryMeta = {
  'مرئيات فضائية': '◈', 'غطاء أرضي ومرئيات معالجة': '▧', 'الارتفاع والتضاريس': '⌁',
  'السكان والديموغرافيا': '◎', 'الحدود الإدارية': '⌖', 'النقل والبنية الأساسية': '⌘',
  'المناخ والطقس': '☼', 'التربة والجيولوجيا': '◌', 'المياه والهيدرولوجيا': '≈',
  'الأخطار والبيئة': 'ϟ', 'البيئة والتنوع الحيوي': '✳', 'البيئة والبيانات المفتوحة': '▤', 'الأسماء الجغرافية والعناوين': '⌖', 'الخرائط الطبوغرافية والكادسترالية': '▤', 'نظم الإحداثيات والمساحة الجيوديسية': '⌖', 'الزراعة والتربة': '♧'
};
const accessClasses = { download: 'download', portal: 'portal', api: 'api', viewer: 'viewer', request: 'request' };
const accessNames = { download: 'تنزيل', portal: 'بوابة', api: 'API', viewer: 'عرض', request: 'طلب بيانات' };
let catalog = [];
let activeCategory = 'الكل';
let viewMode = 'grid';
let favorites = new Set(JSON.parse(localStorage.getItem('geosource-favorites') || '[]'));
let theme = localStorage.getItem('geosource-theme') || 'dark';

document.documentElement.dataset.theme = theme;

// Two sources, same shape: the dynamic API (server.mjs locally, Cloudflare Pages
// Functions in production) and the static JSON fallback (GitHub Pages or any
// static host). Both are relative so the app runs at a domain root or a subpath.
const CATALOG_SOURCES = ['api/sources', 'data/catalog.json'];

async function getCatalog() {
  let lastError;
  for (const url of CATALOG_SOURCES) {
    try {
      const response = await fetch(url, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`${url} -> ${response.status}`);
      const payload = await response.json();
      const items = Array.isArray(payload) ? payload : payload.items;
      if (!Array.isArray(items) || !items.length) throw new Error(`${url} -> empty catalog`);
      catalog = items;
      break;
    } catch (err) {
      lastError = err;
      console.warn('[GeoSource] catalog source failed:', url, err.message);
    }
  }
  if (!catalog.length) throw lastError || new Error('catalog unavailable');
  const categories = [...new Set(catalog.map(x => x.category))];
  $('#sourceCount').textContent = catalog.length.toString().padStart(2, '0');
  $('#categoryCount').textContent = categories.length.toString().padStart(2, '0');
  renderCategories(categories);
  render();
}

function renderCategories(categories) {
  const strip = $('#categoryStrip');
  strip.innerHTML = `<button class="category-chip active" data-category="الكل"><span>✳</span> الكل <small>${catalog.length}</small></button>` + categories.map(cat => {
    const count = catalog.filter(x => x.category === cat).length;
    return `<button class="category-chip" data-category="${escapeHTML(cat)}"><span>${categoryMeta[cat] || '◈'}</span>${escapeHTML(cat)}<small>${count}</small></button>`;
  }).join('');
  $$('.category-chip', strip).forEach(btn => btn.addEventListener('click', () => {
    activeCategory = btn.dataset.category;
    $$('.category-chip', strip).forEach(x => x.classList.toggle('active', x === btn));
    render();
  }));
}

function currentFilters() {
  const q = ($('#catalogSearch').value || $('#heroSearch').value || '').trim().toLocaleLowerCase('ar');
  const region = $('input[name="region"]:checked')?.value || 'all';
  const access = $$('input[name="access"]:checked').map(x => x.value);
  const favOnly = $('#favoritesOnly').checked;
  const sort = $('#sortSelect').value;
  return { q, region, access, favOnly, sort };
}

function getVisibleItems() {
  const f = currentFilters();
  let items = catalog.filter(item => {
    const text = [item.name, item.short, item.category, item.region, item.resolution, item.formats, item.bestFor, item.note, item.license, item.publisher, item.coverage, item.registration, ...(item.tags || [])].join(' ').toLocaleLowerCase('ar');
    const regionOK = f.region === 'all' || item.region.includes(f.region);
    const accessOK = !f.access.length || f.access.includes(item.access);
    const categoryOK = activeCategory === 'الكل' || item.category === activeCategory;
    const searchOK = !f.q || text.includes(f.q);
    const favOK = !f.favOnly || favorites.has(item.id);
    return regionOK && accessOK && categoryOK && searchOK && favOK;
  });
  if (f.sort === 'az') items.sort((a,b) => a.name.localeCompare(b.name));
  else if (f.sort === 'category') items.sort((a,b) => a.category.localeCompare(b.category) || a.priority - b.priority);
  else items.sort((a,b) => a.priority - b.priority || a.name.localeCompare(b.name));
  return items;
}

function activeFilterCount() {
  const f = currentFilters();
  return (f.region !== 'all' ? 1 : 0) + f.access.length + (f.favOnly ? 1 : 0) + (activeCategory !== 'الكل' ? 1 : 0);
}

function render() {
  const items = getVisibleItems();
  const count = activeFilterCount();
  const badge = $('#activeFilters');
  if (badge) {
    badge.textContent = count;
    $('#filtersToggle')?.classList.toggle('has-active', count > 0);
  }
  const applyCount = $('#applyCount');
  if (applyCount) applyCount.textContent = items.length;
  $('#resultsLabel').innerHTML = `عرض <b>${items.length}</b> من ${catalog.length} مصدر`;
  $('#favCount').textContent = favorites.size;
  $('#sourceGrid').classList.toggle('list-view', viewMode === 'list');
  $('#sourceGrid').innerHTML = items.map(cardHTML).join('');
  renderEgyptHighlights();
  $('#emptyState').hidden = items.length !== 0;
  $$('.source-card').forEach(card => {
    $('.card-main', card).addEventListener('click', () => openDetails(card.dataset.id));
    $('.favorite-button', card).addEventListener('click', e => { e.stopPropagation(); toggleFavorite(card.dataset.id); });
    $('.source-open', card).addEventListener('click', e => { e.stopPropagation(); const item = catalog.find(x => x.id === card.dataset.id); window.open(item.url, '_blank', 'noopener,noreferrer'); });
  });
}

function cardHTML(item) {
  const fav = favorites.has(item.id);
  return `<article class="source-card" data-id="${item.id}">
    <div class="card-top"><span class="category-icon">${categoryMeta[item.category] || '◈'}</span><span class="card-category">${escapeHTML(item.category)}</span><button class="favorite-button ${fav ? 'saved' : ''}" aria-label="${fav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}">${fav ? '★' : '☆'}</button></div>
    <button class="card-main" type="button"><span class="source-id">${item.id} / ${escapeHTML(item.region)}</span><h3>${escapeHTML(item.name)}</h3><p class="source-short">${escapeHTML(item.short)}</p><p class="best-for">${escapeHTML(item.bestFor)}</p>
      <div class="meta-row"><span>◫ ${escapeHTML(item.resolution)}</span><span>▤ ${escapeHTML(item.formats.split(',').slice(0,2).join(', '))}</span></div></button>
    <div class="card-bottom"><span class="access-badge ${accessClasses[item.access]}">${accessNames[item.access]}</span><span class="license-mini">${escapeHTML(item.license.split(';')[0])}</span><button class="source-open" type="button">افتح المصدر <span>↗</span></button></div>
  </article>`;
}

function openDetails(id) {
  const item = catalog.find(x => x.id === id);
  if (!item) return;
  const tags = (item.tags || []).map(tag => `<span>${escapeHTML(tag)}</span>`).join('');
  $('#detailContent').innerHTML = `<div class="detail-eyebrow">${item.id} · ${escapeHTML(item.category)}</div><h2>${escapeHTML(item.name)}</h2><p class="detail-short">${escapeHTML(item.short)}</p>
    <div class="detail-tags">${tags}</div>
    <div class="detail-grid">
      ${detailCell('الجهة الناشرة', item.publisher || 'راجع صفحة المصدر')}${detailCell('أفضل استخدام', item.bestFor)}${detailCell('النطاق', item.region)}${detailCell('الدقة المكانية', item.resolution)}${detailCell('الفترة الزمنية', item.coverage)}${detailCell('الصيغ', item.formats)}${detailCell('طريقة الوصول', item.accessLabel)}${detailCell('التسجيل', item.registration)}${detailCell('الترخيص', item.license)}${item.lastVerified ? detailCell('آخر مراجعة تحريرية', item.lastVerified) : ''}
    </div>
    <div class="detail-warning"><b>ملاحظات مهمة قبل الاستخدام</b><p>${escapeHTML(item.note)}</p></div>
    <div class="detail-actions"><a class="primary-link" href="${escapeAttr(item.url)}" target="_blank" rel="noopener noreferrer">انتقل إلى المصدر <span>↗</span></a><a class="secondary-link" href="${escapeAttr(item.docs)}" target="_blank" rel="noopener noreferrer">التوثيق والتفاصيل ↗</a><button class="secondary-link" id="copySource">نسخ رابط المصدر</button></div>`;
  $('#detailDialog').showModal();
  $('#copySource').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(item.url); $('#copySource').textContent = 'تم نسخ الرابط ✓'; }
    catch { $('#copySource').textContent = 'انسخ الرابط من زر المصدر'; }
  });
}
function renderEgyptHighlights() {
  const host = $('#egyptCards');
  if (!host) return;
  const featured = catalog.filter(x => x.featuredEgypt).sort((a,b) => a.priority - b.priority || a.id.localeCompare(b.id));
  host.innerHTML = featured.map(item => `<a class="egypt-card" href="${escapeAttr(item.url)}" target="_blank" rel="noopener noreferrer" title="${escapeAttr(item.name)}"><span class="mini-icon">${categoryMeta[item.category] || '⌖'}</span><div><b>${escapeHTML(item.name.replace('Egyptian Survey Authority — ', 'ESA — ').replace('Egyptian Meteorological Authority — ', 'EMA — ').replace('Egyptian Environmental Affairs Agency — ', 'EEAA — ').replace('National Water Research Center — ', 'NWRC — ').replace('NARSS / Ministry of Agriculture — ', 'NARSS — '))}</b><small>${escapeHTML(item.short)} · ${escapeHTML(accessNames[item.access] || item.access)}</small></div><span class="arrow">↗</span></a>`).join('');
}

function detailCell(label, value) { return `<div class="detail-cell"><small>${label}</small><p>${escapeHTML(value)}</p></div>`; }
function toggleFavorite(id) {
  favorites.has(id) ? favorites.delete(id) : favorites.add(id);
  localStorage.setItem('geosource-favorites', JSON.stringify([...favorites]));
  render();
}
function escapeHTML(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeAttr(value) { return escapeHTML(value); }
function syncSearch(value, from) {
  $('#catalogSearch').value = value;
  $('#heroSearch').value = value;
  render();
  if (from === 'hero' && value) document.querySelector('#catalog').scrollIntoView({ behavior: 'smooth' });
}

$('#catalogSearch').addEventListener('input', e => syncSearch(e.target.value, 'catalog'));
$('#heroSearch').addEventListener('input', e => syncSearch(e.target.value, 'hero'));
$('#heroSearch').addEventListener('keydown', e => { if (e.key === 'Enter') document.querySelector('#catalog').scrollIntoView({ behavior: 'smooth' }); });
$$('.hero-quick button').forEach(btn => btn.addEventListener('click', () => syncSearch(btn.dataset.query, 'hero')));
$$('input[name="region"], input[name="access"], #favoritesOnly, #sortSelect').forEach(el => el.addEventListener('change', render));
$('#resetFilters').addEventListener('click', resetFilters);
$('#emptyReset').addEventListener('click', resetFilters);
function resetFilters() {
  $('#catalogSearch').value = ''; $('#heroSearch').value = '';
  $$('input[name="region"]').forEach(x => x.checked = x.value === 'all');
  $$('input[name="access"]').forEach(x => x.checked = false);
  $('#favoritesOnly').checked = false; activeCategory = 'الكل';
  $$('.category-chip').forEach(x => x.classList.toggle('active', x.dataset.category === 'الكل'));
  render();
}
$$('.view-switch button').forEach(btn => btn.addEventListener('click', () => {
  viewMode = btn.dataset.view; $$('.view-switch button').forEach(x => x.classList.toggle('active', x === btn));
  render();
}));
$('#dialogClose').addEventListener('click', () => $('#detailDialog').close());
$('#detailDialog').addEventListener('click', e => { if (e.target === $('#detailDialog')) $('#detailDialog').close(); });
$('#themeToggle').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = theme;
  localStorage.setItem('geosource-theme', theme);
});
$('#egyptExplore').addEventListener('click', () => {
  resetFilters(); $('input[name="region"][value="مصر"]').checked = true; render();
});
/* mobile navigation and filter sheet */
const navToggle = $('#navToggle'), mobileMenu = $('#mobileMenu');
if (navToggle && mobileMenu) {
  const setMenu = open => { mobileMenu.hidden = !open; navToggle.setAttribute('aria-expanded', String(open)); };
  navToggle.addEventListener('click', () => setMenu(mobileMenu.hidden));
  $$('#mobileMenu a').forEach(a => a.addEventListener('click', () => setMenu(false)));
}
const filtersPanel = $('#filtersPanel'), filtersToggle = $('#filtersToggle'), filtersClose = $('#filtersClose'), filtersBackdrop = $('#filterBackdrop');
function setFilters(open) {
  if (!filtersPanel) return;
  filtersPanel.classList.toggle('is-open', open);
  if (filtersBackdrop) { filtersBackdrop.hidden = !open; }
  if (filtersToggle) filtersToggle.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('filters-open', open);
}
if (filtersToggle) filtersToggle.addEventListener('click', () => setFilters(!filtersPanel.classList.contains('is-open')));
if (filtersClose) filtersClose.addEventListener('click', () => setFilters(false));
const filtersApply = $('#filtersApply');
if (filtersApply) filtersApply.addEventListener('click', () => setFilters(false));
if (filtersBackdrop) filtersBackdrop.addEventListener('click', () => setFilters(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape') setFilters(false); });

getCatalog().catch(err => { console.error(err); $('#resultsLabel').textContent = 'تعذر تحميل الكتالوج'; });

/* fluid layout: switch the filter column to the sheet when it no longer fits beside the grid */
const filterLayoutEl = document.querySelector('.filter-layout');
function updateCompact() {
  if (!filterLayoutEl) return;
  document.body.classList.toggle('compact', filterLayoutEl.clientWidth < 840);
}
updateCompact();
if (window.ResizeObserver && filterLayoutEl) new ResizeObserver(updateCompact).observe(filterLayoutEl);
window.addEventListener('resize', updateCompact);
window.addEventListener('orientationchange', updateCompact);
