(() => {
  'use strict';

  const API_BASE = (window.GEOSOURCE_API_BASE || '/api/v1').replace(/\/$/, '');
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const state = {
    map: null,
    drawnItems: null,
    aoi: null,
    scenes: [],
    selectedScene: null,
    jobs: new Map(),
    pollers: new Map(),
    autoDownloadJobs: new Set(),
    canClip: false,
    clientClip: false,
    capabilities: null,
  };

  function apiUrl(path) {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return `${API_BASE}${normalized}`;
  }

  async function api(path, options = {}) {
    let response;
    try {
      response = await fetch(apiUrl(path), {
        ...options,
        headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) },
      });
    } catch (error) {
      throw new Error('مش قادر أوصل لمحرك GeoSource. تأكد إن الـBackend شغال وإن إعداد API URL صحيح.');
    }
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : null;
    if (!response.ok) {
      const detail = payload?.detail || payload?.message || `HTTP ${response.status}`;
      throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    }
    return payload;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(Number(bytes))) return '—';
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = Number(bytes), index = 0;
    while (size >= 1024 && index < units.length - 1) { size /= 1024; index += 1; }
    return `${size.toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
  }

  function localISODate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function initDates() {
    const now = new Date();
    const ago = new Date(now);
    ago.setDate(ago.getDate() - 45);
    $('#dateTo').value = localISODate(now);
    $('#dateFrom').value = localISODate(ago);
  }

  function extractGeometry(value) {
    if (!value || typeof value !== 'object') throw new Error('ملف GeoJSON غير صالح.');
    if (value.type === 'Feature' && value.geometry) return value.geometry;
    if (value.type === 'FeatureCollection' && Array.isArray(value.features)) {
      const geometries = value.features.map(f => f?.geometry).filter(g => g && ['Polygon', 'MultiPolygon'].includes(g.type));
      if (!geometries.length) throw new Error('ملف GeoJSON لا يحتوي على Polygon أو MultiPolygon.');
      const polygons = geometries.flatMap(g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
      return polygons.length === 1 ? { type: 'Polygon', coordinates: polygons[0] } : { type: 'MultiPolygon', coordinates: polygons };
    }
    if (['Polygon', 'MultiPolygon'].includes(value.type)) return value;
    throw new Error('النوع المدعوم Polygon أو MultiPolygon فقط.');
  }

  function setAoi(geometry, label = 'منطقة دراسة محددة') {
    state.aoi = geometry;
    if (state.drawnItems && window.L) {
      state.drawnItems.clearLayers();
      const layer = L.geoJSON(geometry, { style: { color: '#65e2da', weight: 2, fillColor: '#38c4bd', fillOpacity: 0.13, dashArray: '5 4' } });
      layer.eachLayer(child => state.drawnItems.addLayer(child));
      if (state.map) state.map.fitBounds(state.drawnItems.getBounds(), { padding: [26, 26], maxZoom: 14 });
    }
    $('#aoiSummary').textContent = label;
    $('#aoiState').textContent = 'جاهزة للبحث';
    $('#aoiState').classList.add('ready');
    $('.aoi-dot').classList.add('active');
    updateEstimate();
  }

  function clearAoi() {
    state.aoi = null;
    if (state.drawnItems) state.drawnItems.clearLayers();
    $('#aoiSummary').textContent = 'ارسم مستطيلًا أو مضلعًا على الخريطة';
    $('#aoiState').textContent = 'لم تُحدد المنطقة';
    $('#aoiState').classList.remove('ready');
    $('.aoi-dot').classList.remove('active');
    $('#exportEstimate').innerHTML = '<span>⌁</span> تقدير مساحة وحجم الإخراج يظهر بعد تحديد AOI.';
    toggleDownloadEnabled();
  }

  function updateAoiFromMap() {
    if (!state.drawnItems || state.drawnItems.getLayers().length === 0) return clearAoi();
    const featureCollection = state.drawnItems.toGeoJSON();
    try {
      const geometry = extractGeometry(featureCollection);
      const vertices = geometry.type === 'Polygon' ? geometry.coordinates[0].length : geometry.coordinates.reduce((n, p) => n + p[0].length, 0);
      setAoi(geometry, `حدود مرسومة · ${vertices} نقطة`);
    } catch (error) {
      showError(error.message);
    }
  }

  function initMap() {
    if (!window.L || !window.L.Control || !window.L.Control.Draw || !$('#aoiMap')) {
      $('#mapFallback').hidden = false;
      $('#mapFallback').textContent = 'خريطة الرسم غير متاحة حاليًا. ارفع ملف GeoJSON أو الصق الإحداثيات من أسفل.';
      return;
    }
    state.map = L.map('aoiMap', { zoomControl: true, scrollWheelZoom: false }).setView([27.7, 30.8], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(state.map);
    state.drawnItems = new L.FeatureGroup();
    state.map.addLayer(state.drawnItems);
    const drawControl = new L.Control.Draw({
      position: 'topleft',
      draw: {
        polygon: { allowIntersection: false, showArea: true, shapeOptions: { color: '#65e2da', weight: 2, fillOpacity: .12 } },
        rectangle: { shapeOptions: { color: '#65e2da', weight: 2, fillOpacity: .12 } },
        polyline: false, circle: false, circlemarker: false, marker: false,
      },
      edit: { featureGroup: state.drawnItems, remove: true },
    });
    state.map.addControl(drawControl);
    state.map.on(L.Draw.Event.CREATED, event => {
      state.drawnItems.clearLayers();
      state.drawnItems.addLayer(event.layer);
      updateAoiFromMap();
    });
    state.map.on(L.Draw.Event.EDITED, updateAoiFromMap);
    state.map.on(L.Draw.Event.DELETED, updateAoiFromMap);

    // Small editable sample AOI makes the first use immediately testable.
    const sample = {
      type: 'Polygon',
      coordinates: [[[31.205, 29.955], [31.285, 29.955], [31.285, 30.015], [31.205, 30.015], [31.205, 29.955]]],
    };
    setAoi(sample, 'مثال القاهرة · قابل للتعديل أو المسح');
  }

  function showError(message) {
    const box = $('#searchError');
    box.textContent = message;
    box.hidden = false;
  }

  function clearError() {
    $('#searchError').hidden = true;
    $('#searchError').textContent = '';
  }

  function sceneDate(scene) {
    if (!scene.datetime) return 'تاريخ غير محدد';
    return new Date(scene.datetime).toLocaleString('en-GB', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
  }

  function renderSceneCard(scene) {
    const cloud = Number.isFinite(Number(scene.cloud_cover)) ? `${Number(scene.cloud_cover).toFixed(1)}%` : 'غير معروف';
    const selected = state.selectedScene?.id === scene.id ? 'selected' : '';
    const previewUrl = scene.thumbnail || (scene.bands?.some(b => b.key === 'red') && scene.bands?.some(b => b.key === 'green') && scene.bands?.some(b => b.key === 'blue') ? apiUrl(`/items/${encodeURIComponent(scene.id)}/preview`) : null);
    const preview = previewUrl ? `<img src="${escapeHtml(previewUrl)}" alt="معاينة ${escapeHtml(scene.id)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />` : '';
    return `<article class="scene-card ${selected}" data-scene-id="${escapeHtml(scene.id)}" tabindex="0" role="button" aria-label="اختيار المشهد ${escapeHtml(scene.id)}">
      <div class="scene-preview"><div class="preview-fallback">◈</div>${preview}<span class="cloud-tag">☁ ${cloud}</span><span class="scene-date">${escapeHtml(sceneDate(scene))}</span></div>
      <div class="scene-info"><h3 title="${escapeHtml(scene.id)}">${escapeHtml(scene.id)}</h3>
        <div class="scene-sub"><span>${escapeHtml(scene.mgrs_tile || scene.platform || 'Sentinel-2')}</span><span>${scene.bands?.length || 0} Bands</span></div>
        <div class="scene-footer"><span>${scene.gsd ? `${escapeHtml(scene.gsd)} m nominal` : 'Sentinel‑2 L2A'}</span><span>اختيار المشهد ↗</span></div>
      </div>
    </article>`;
  }

  // Direct links to the provider's own files, so nothing dead-ends on this page.
  function renderSourceLinks(scene) {
    const box = $('#sourceLinks');
    if (!box) return;
    const bands = (scene.bands || []).filter(b => b.href);
    const rows = bands.slice(0, 12).map(b =>
      `<a class="source-link" href="${escapeHtml(b.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(b.label)} <span>↗</span></a>`).join('');
    const item = scene.source_url
      ? `<a class="source-link source-link-primary" href="${escapeHtml(scene.source_url)}" target="_blank" rel="noopener noreferrer">صفحة المشهد في Earth Search <span>↗</span></a>`
      : '';
    box.innerHTML = `<div class="source-links-head"><b>تحميل مباشر من المصدر</b><small>ملفات COG الأصلية على S3 — تفتح على موقع المزود مباشرة</small></div><div class="source-links-grid">${item}${rows}</div>`;
  }

  function renderScenes() {
    const grid = $('#resultsGrid');
    if (!state.scenes.length) {
      grid.innerHTML = `<div class="empty-workbench"><div class="empty-satellite">⌕</div><h3>مفيش مشاهد مطابقة</h3><p>جرّب توسّع الفترة الزمنية أو تزود نسبة السحب المسموح بها أو تعدّل حدود AOI.</p></div>`;
      return;
    }
    grid.innerHTML = state.scenes.map(renderSceneCard).join('');
    $$('.scene-card', grid).forEach(card => {
      const select = () => selectScene(card.dataset.sceneId);
      card.addEventListener('click', select);
      card.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); } });
    });
  }

  async function searchScenes() {
    clearError();
    if (!state.aoi) return showError('حدد منطقة الدراسة على الخريطة أو ارفع ملف GeoJSON قبل البحث.');
    const start = $('#dateFrom').value;
    const end = $('#dateTo').value;
    if (!start || !end || start > end) return showError('راجع التاريخين: تاريخ البداية لازم يكون قبل تاريخ النهاية.');
    const button = $('#searchScenes');
    button.disabled = true;
    button.innerHTML = '<span>◌</span> جاري البحث في الأرشيف... <b>…</b>';
    $('#resultsDescription').textContent = 'الاتصال بفهرس Earth Search وجلب المشاهد المتقاطعة مع AOI.';
    $('#resultsCount').textContent = 'جاري البحث';
    $('#resultsGrid').innerHTML = '<div class="empty-workbench"><div class="empty-satellite">◌</div><h3>بنراجع الأرشيف الفضائي</h3><p>بيتم البحث حسب الموقع والتاريخ وترتيب النتائج حسب أقل نسبة سحب.</p></div>';
    try {
      const result = await api('/discovery/search', {
        method: 'POST',
        body: JSON.stringify({ geometry: state.aoi, start_date: start, end_date: end, cloud_cover_max: Number($('#cloudMax').value), limit: Number($('#resultLimit').value) }),
      });
      state.scenes = result.items || [];
      if (state.selectedScene && !state.scenes.some(x => x.id === state.selectedScene.id)) clearSelectedScene();
      $('#resultsCount').textContent = `${result.count} مشهد`;
      $('#resultsDescription').textContent = result.count ? `المشاهد اللي السحب فيها ≤ ${$('#cloudMax').value}%، من الأحدث حسب أولوية السحب.` : 'لم يتم العثور على مشاهد مطابقة ضمن الفلاتر الحالية.';
      if (result.has_more) $('#resultsDescription').textContent += ' · يوجد المزيد في الأرشيف.';
      renderScenes();
    } catch (error) {
      state.scenes = [];
      $('#resultsGrid').innerHTML = '<div class="empty-workbench"><div class="empty-satellite">!</div><h3>البحث لم يكتمل</h3><p>شوف رسالة الخطأ بالأسفل.</p></div>';
      $('#resultsCount').textContent = 'تعذر البحث';
      showError(error.message);
    } finally {
      button.disabled = false;
      button.innerHTML = '<span>⌕</span> ابحث عن المرئيات <b>↗</b>';
    }
  }

  function selectScene(id) {
    const scene = state.scenes.find(item => item.id === id);
    if (!scene) return;
    state.selectedScene = scene;
    $('#noScene').hidden = true;
    $('#selectedScene').hidden = false;
    $('#selectedSceneName').textContent = scene.id;
    $('#selectedSceneMeta').textContent = `${sceneDate(scene)} · Cloud ${Number(scene.cloud_cover || 0).toFixed(1)}% · ${scene.bands.length} متاح`;
    $('#sceneState').textContent = 'المشهد محدد';
    $('#sceneState').classList.add('ready');
    const recommended = ['blue', 'green', 'red', 'nir'];
    $('#bandsGrid').innerHTML = (scene.bands || []).map(band => {
      const checked = recommended.includes(band.key) ? 'checked' : '';
      return `<label class="band-option"><input type="checkbox" name="selectedBand" value="${escapeHtml(band.key)}" ${checked} /><span><b>${escapeHtml(band.label)}</b><small>${escapeHtml(band.resolution_m)} m · ${escapeHtml(band.key)}</small></span></label>`;
    }).join('');
    $$('input[name="selectedBand"]').forEach(input => input.addEventListener('change', updateEstimate));
    renderSourceLinks(scene);
    renderScenes();
    updateEstimate();
    $('#sceneDetails').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function clearSelectedScene() {
    state.selectedScene = null;
    $('#noScene').hidden = false;
    $('#selectedScene').hidden = true;
    $('#sceneState').textContent = 'اختار مشهدًا أولًا';
    $('#sceneState').classList.remove('ready');
    toggleDownloadEnabled();
    renderScenes();
  }

  function selectedBands() {
    return $$('input[name="selectedBand"]:checked').map(input => input.value);
  }

  async function updateEstimate() {
    toggleDownloadEnabled();
    if (!state.aoi) return;
    const resolution = Number($('#outputResolution').value || 10);
    const selectedCount = selectedBands().length;
    try {
      const estimate = await api('/processing/estimate', { method: 'POST', body: JSON.stringify({ geometry: state.aoi, resolution_m: resolution }) });
      const approxMb = estimate.estimated_uncompressed_mb_per_band * Math.max(1, selectedCount);
      $('#exportEstimate').innerHTML = `<span>⌁</span> المساحة التقريبية <b>${estimate.aoi_area_km2.toLocaleString('en-US')} كم²</b> · ${estimate.estimated_pixels.toLocaleString('en-US')} بكسل · حجم خام تقريبي ${approxMb.toFixed(1)} MB · ${escapeHtml(estimate.auto_crs)}`;
    } catch (error) {
      $('#exportEstimate').innerHTML = `<span>ⓘ</span> ${escapeHtml(error.message)}`;
    }
  }

  // The UI is driven by GET /api/v1/capabilities: clipping/export controls stay
  // disabled with a reason whenever the running engine cannot clip rasters.
  function applyCapabilities(capabilities) {
    state.capabilities = capabilities || null;
    const engines = (capabilities && capabilities.engines) || {};
    const canClip = Boolean(capabilities && ((capabilities.client_side_clip ?? engines.client_side_clip) || (capabilities.sentinel2_cog_clip ?? engines.sentinel2_cog_clip)));
    state.clientClip = Boolean(capabilities && (capabilities.client_side_clip ?? engines.client_side_clip));
    const canEstimate = Boolean(capabilities && (capabilities.aoi_estimate ?? engines.aoi_estimate ?? true));
    state.canClip = canClip;
    document.body.dataset.clipping = canClip ? 'enabled' : 'disabled';

    const setText = (selector, text) => { const node = $(selector); if (node) node.textContent = text; };
    if (canClip) {
      const title = $('#wbTitle');
      if (title) title.innerHTML = 'اختار المرئية.<em> قصّها. نزّلها.</em>';
      setText('#wbSubtitle', 'ابحث مكانيًا وزمنيًا، اختار المشهد والباندات، واستخرج GeoTIFF لمنطقة الدراسة من داخل GeoSource.');
      setText('#exportPanelTitle', 'تصدير GeoTIFF');
      setText('#exportPanelKicker', 'AOI CLIP & EXPORT · IN BROWSER');
      setText('#exportOutputTitle', 'GeoTIFF واحد متعدد الباندات');
      setText('#exportOutputNote', state.clientClip
        ? 'القص والكتابة والضغط (Deflate) في المتصفح · إسقاط UTM · بلا سيرفر'
        : 'قص على منطقة الدراسة · إعادة إسقاط · ضغط Deflate · يبدأ التنزيل تلقائيًا بعد المعالجة');
      setText('#downloadButtonLabel', 'نزّل GeoTIFF');
      setText('#capProcessing', 'AOI mask + Reprojection');
      setText('#capOutput', 'GeoTIFF · Multi-band');
      setText('#wbEngine', 'Earth Search · Public COG · Rasterio/GDAL');
      setText('#jobsKicker', 'DOWNLOAD MANAGER');
      setText('#jobsEmpty', 'كل شيء جاهز. أي ملف تبدأ تنزيله هيظهر هنا.');
      setText('#wbDisclaimer', 'تنويه تشغيلي: هذه النسخة تدعم البحث والتنزيل الفعلي لـ Sentinel‑2 L2A من مجموعة COG العامة عبر Earth Search. Sentinel‑1 وLandsat وCopernicus Data Space ظاهرين في الخطة لكن مش مفعّلين للتنزيل في هذا المحرك. سرعات الخدمة وتوفر الأرشيف تابعان للمزود الخارجي.');
      const note = $('#downloadBlockedNote');
      if (note) note.hidden = true;
    } else {
      const title = $('#wbTitle');
      if (title) title.innerHTML = 'اختار المرئية.<em> شوف المعاينة. قدّر المخرج.</em>';
      setText('#wbSubtitle', 'ابحث مكانيًا وزمنيًا، اختار المشهد، شوف معاينة المزود، وقدّر مساحة وحجم المخرج قبل أي تنزيل.');
      setText('#exportPanelTitle', 'تقدير المخرج');
      setText('#exportPanelKicker', 'AOI ESTIMATE');
      setText('#exportOutputTitle', 'مخرج GeoTIFF (غير مفعّل هنا)');
      setText('#exportOutputNote', canEstimate ? 'التقدير شغال · القص والتصدير يحتاجان محرك المعالجة الخلفي' : 'التقدير غير متاح على هذا المحرك');
      setText('#downloadButtonLabel', 'التنزيل غير متاح');
      setText('#capProcessing', 'تقدير المساحة والحجم');
      setText('#capOutput', 'معاينة + تقدير');
      setText('#wbEngine', 'Earth Search · Public COG · Cloudflare Pages');
      setText('#jobsKicker', 'BACKEND ONLY');
      setText('#jobsEmpty', 'مدير التنزيلات يحتاج محرك المعالجة الخلفي (Rasterio/GDAL). البحث والمعاينة والتقدير شغالين هنا.');
      setText('#wbDisclaimer', 'تنويه تشغيلي: هذه النسخة تعرض البحث في Sentinel‑2 L2A من مجموعة COG العامة عبر Earth Search، مع معاينة المزود وتقدير مساحة وحجم المخرج. قص المرئيات وتصدير GeoTIFF يحتاج محرك المعالجة الخلفي (Rasterio/GDAL) وغير مفعّل على هذه النسخة. Sentinel‑1 وLandsat وCopernicus Data Space في الخطة ولم تُفعّل. سرعة الخدمة وتوفر الأرشيف تابعان للمزود الخارجي.');
      const note = $('#downloadBlockedNote');
      if (note) {
        note.hidden = false;
        note.textContent = 'تنزيل GeoTIFF غير متاح على هذه النسخة: محرك المعالجة (Rasterio/GDAL) غير موصول. البحث والمعاينة والتقدير شغالين.';
      }
      renderJobs();
    }
    toggleDownloadEnabled();
    return canClip;
  }

  function toggleDownloadEnabled() {
    const ready = Boolean(state.aoi && state.selectedScene && selectedBands().length);
    const button = $('#startDownload');
    const blocked = !state.canClip;
    button.disabled = blocked || !ready;
    button.setAttribute('aria-disabled', String(blocked || !ready));
    if (blocked) {
      button.title = 'التنزيل يحتاج محرك المعالجة الخلفي (Rasterio/GDAL) وغير مفعّل على هذه النسخة.';
    } else {
      button.removeAttribute('title');
    }
  }

  function renderJobs() {
    const jobs = [...state.jobs.values()].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    $('#jobsCount').textContent = `${jobs.length} مهام`;
    if (!jobs.length) {
      $('#jobsList').innerHTML = state.canClip
        ? '<div class="jobs-empty">كل شيء جاهز. أي ملف تبدأ تنزيله هيظهر هنا.</div>'
        : '<div class="jobs-empty">مدير التنزيلات يحتاج محرك المعالجة الخلفي (Rasterio/GDAL). البحث والمعاينة والتقدير شغالين هنا.</div>';
      return;
    }
    $('#jobsList').innerHTML = jobs.map(job => {
      const progress = Math.max(0, Math.min(100, Number(job.progress || 0)));
      const statusLabel = { queued: 'في الانتظار', running: 'جاري المعالجة', cancelling: 'إيقاف المهمة', completed: 'جاهز للتنزيل', error: 'فشل', cancelled: 'ملغي' }[job.status] || job.status;
      let action = '';
      if (job.status === 'completed') action = `<button class="download-job" data-download-job="${escapeHtml(job.id)}">تنزيل GeoTIFF ↓</button>`;
      else if (['queued', 'running'].includes(job.status)) action = `<button class="cancel-job" data-cancel-job="${escapeHtml(job.id)}">إلغاء</button>`;
      const result = job.result ? `<div class="job-stage">${escapeHtml(job.result.filename)} · ${formatBytes(job.result.size_bytes)} · ${escapeHtml(job.result.crs)}</div>` : '';
      const error = job.error ? `<div class="job-stage" style="color:#ffa9b1">${escapeHtml(job.error)}</div>` : '';
      return `<article class="job-row"><div class="job-main"><div class="job-title">${escapeHtml(job.item_id || 'Sentinel‑2 scene')} <span>· ${escapeHtml(statusLabel)}</span></div><div class="job-stage">${escapeHtml(job.stage || '')}</div>${result}${error}<div class="job-progress"><span style="width:${progress}%"></span></div><div class="job-percent">${progress}%</div></div><div class="job-actions">${action}</div></article>`;
    }).join('');
    $$('[data-download-job]').forEach(button => button.addEventListener('click', () => downloadJob(button.dataset.downloadJob)));
    $$('[data-cancel-job]').forEach(button => button.addEventListener('click', () => cancelJob(button.dataset.cancelJob)));
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 90000);
  }

  async function clipInBrowser(bandKeys, button) {
    const label = $('#downloadButtonLabel');
    const setLabel = text => { if (label) label.textContent = text; };
    button.disabled = true;
    try {
      if (!window.GeoSourceClip) throw new Error('وحدة القص في المتصفح لم تُحمّل.');
      setLabel('جاري القراءة…');
      const result = await window.GeoSourceClip.clipScene({
        item: state.selectedScene,
        geometry: state.aoi,
        bandKeys,
        resolution: Number($('#outputResolution').value || 10),
        outputEpsg: (() => { const v = $('#outputCrs') ? $('#outputCrs').value : 'AUTO_UTM'; return v && v !== 'AUTO_UTM' ? Number(String(v).replace('EPSG:', '')) : null; })(),
        onProgress: (pct, stage) => {
          setLabel(`${stage} · ${pct}%`);
          $('#exportEstimate').innerHTML = `<span>◌</span> ${escapeHtml(stage)} · ${pct}%`;
        },
      });
      const check = await window.GeoSourceClip.verify(result.bytes);
      const filename = `${state.selectedScene.id}_AOI_${result.pixelSize}m_${result.bands.join('-')}.tif`;
      triggerDownload(result.blob, filename);
      window.__gsLastClip = { filename, bytes: result.bytes, check, bounds: result.bounds, pixelSize: result.pixelSize };
      $('#exportEstimate').innerHTML = `<span>⌁</span> <b>${escapeHtml(filename)}</b> · ${check.width}×${check.height} بكسل · ${result.pixelSize} م · EPSG:${check.epsg} · ${(check.bytes / 1048576).toFixed(2)} MB${result.compressed ? ' · Deflate' : ''} · نزل من المتصفح`;
      setLabel('نزّل GeoTIFF');
    } catch (error) {
      showError(error.message || 'تعذر إنشاء ملف GeoTIFF.');
      setLabel('نزّل GeoTIFF');
    } finally {
      button.disabled = false;
    }
  }

  async function startDownload() {
    if (!state.canClip) {
      showError('التنزيل غير متاح على هذه النسخة.');
      return;
    }
    if (!state.selectedScene || !state.aoi) return;
    const bandKeys = selectedBands();
    if (!bandKeys.length) return showError('اختار Band واحدًا على الأقل.');
    const button = $('#startDownload');
    if (state.clientClip) return clipInBrowser(bandKeys, button);
    button.disabled = true;
    button.innerHTML = '<span>◌</span> تجهيز مهمة التنزيل... <b>…</b>';
    try {
      const job = await api(`/items/${encodeURIComponent(state.selectedScene.id)}/download`, {
        method: 'POST',
        body: JSON.stringify({ geometry: state.aoi, band_keys: bandKeys, resolution_m: Number($('#outputResolution').value), output_crs: $('#outputCrs').value }),
      });
      state.jobs.set(job.id, job);
      state.autoDownloadJobs.add(job.id);
      renderJobs();
      pollJob(job.id);
      $('#jobsList').scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (error) {
      showError(error.message);
    } finally {
      button.innerHTML = '<span>↓</span> حمّل المرئية <b>↗</b>';
      toggleDownloadEnabled();
    }
  }

  async function pollJob(jobId) {
    if (state.pollers.has(jobId)) return;
    const timer = setInterval(async () => {
      try {
        const job = await api(`/jobs/${encodeURIComponent(jobId)}`);
        state.jobs.set(jobId, job);
        renderJobs();
        if (['completed', 'error', 'cancelled'].includes(job.status)) {
          clearInterval(timer);
          state.pollers.delete(jobId);
          if (job.status === 'completed' && state.autoDownloadJobs.has(jobId)) {
            state.autoDownloadJobs.delete(jobId);
            downloadJob(jobId);
          } else {
            state.autoDownloadJobs.delete(jobId);
          }
        }
      } catch (error) {
        clearInterval(timer);
        state.pollers.delete(jobId);
        showError(`تعذر متابعة مهمة التنزيل: ${error.message}`);
      }
    }, 1400);
    state.pollers.set(jobId, timer);
    try {
      const initial = await api(`/jobs/${encodeURIComponent(jobId)}`);
      state.jobs.set(jobId, initial);
      renderJobs();
    } catch { /* polling interval will display a persistent error if required */ }
  }

  async function cancelJob(jobId) {
    try {
      const job = await api(`/jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
      state.jobs.set(jobId, job);
      renderJobs();
    } catch (error) { showError(error.message); }
  }

  function downloadJob(jobId) {
    window.location.href = apiUrl(`/jobs/${encodeURIComponent(jobId)}/download`);
  }

  async function loadExistingJobs() {
    try {
      const payload = await api('/jobs');
      for (const job of payload.jobs || []) {
        state.jobs.set(job.id, job);
        if (['queued', 'running', 'cancelling'].includes(job.status)) pollJob(job.id);
      }
      renderJobs();
    } catch { /* API may be starting; it is not fatal to map editing */ }
  }

  function bindControls() {
    $('#searchScenes').addEventListener('click', searchScenes);
    $('#clearAoi').addEventListener('click', clearAoi);
    $('#cloudMax').addEventListener('input', () => { $('#cloudValue').textContent = $('#cloudMax').value; });
    $('#outputResolution').addEventListener('change', updateEstimate);
    $('#startDownload').addEventListener('click', startDownload);
    $('#unselectScene').addEventListener('click', clearSelectedScene);
    $('#selectAllBands').addEventListener('click', () => { $$('input[name="selectedBand"]').forEach(x => x.checked = true); updateEstimate(); });
    $('#selectRecommended').addEventListener('click', () => {
      const recommended = new Set(['blue', 'green', 'red', 'nir']);
      $$('input[name="selectedBand"]').forEach(x => x.checked = recommended.has(x.value));
      updateEstimate();
    });
    $('#exampleAoi').addEventListener('click', () => {
      const sample = { type: 'Polygon', coordinates: [[[31.205, 29.955], [31.285, 29.955], [31.285, 30.015], [31.205, 30.015], [31.205, 29.955]]] };
      setAoi(sample, 'مثال القاهرة · قابل للتعديل أو المسح');
    });
    $('#toggleGeojson').addEventListener('click', () => {
      const textarea = $('#geojsonText');
      textarea.hidden = !textarea.hidden;
      $('#importGeojsonText').hidden = textarea.hidden;
      if (!textarea.hidden) textarea.focus();
    });
    $('#importGeojsonText').addEventListener('click', () => {
      try { setAoi(extractGeometry(JSON.parse($('#geojsonText').value)), 'GeoJSON تم استيراده'); }
      catch (error) { showError(error.message || 'تعذر قراءة GeoJSON.'); }
    });
    $('#geojsonFile').addEventListener('change', async event => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        const value = JSON.parse(await file.text());
        setAoi(extractGeometry(value), `ملف ${file.name}`);
        clearError();
      } catch (error) { showError(error.message || 'ملف GeoJSON غير صالح.'); }
      event.target.value = '';
    });
  }

  async function boot() {
    initDates();
    bindControls();
    initMap();
    let capabilities = null;
    try {
      capabilities = await api('/capabilities');
    } catch {
      capabilities = null;
    }
    applyCapabilities(capabilities);
    await loadExistingJobs();
    try {
      await api('/health');
      document.body.dataset.api = 'online';
    } catch {
      document.body.dataset.api = 'offline';
      showError('واجهة العمل جاهزة، لكن محرك المعالجة غير متصل. شغّل backend على المنفذ 8000 أو اضبط عنوانه في إعدادات النشر.');
    }
  }

  // Exposed so the enabled-capability state can be exercised against the same code path.
  window.__gsApplyCapabilities = applyCapabilities;

  document.addEventListener('DOMContentLoaded', boot);
})();
