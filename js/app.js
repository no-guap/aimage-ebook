/* AIMAGE reader. StPageFlip 2.0.7 is vendored under MIT. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'aimage-photography-camera-v1';
  let meta, flip, current = 0, single = true, pageW = 0, pageH = 0, busy = false, pendingNavigation = false, viewMode = 'spread';
  let loaded = new Map(), saved = 0, hasNavigated = false, backgroundStarted = false, generation = 0, layoutKey = '';
  try { saved = Math.max(0, Number(localStorage.getItem(storageKey)) || 0); } catch (_) {}
  const visible = () => single || current === 0 || current === meta.total - 1 ? [current] : [current, current + 1];
  const pad = n => String(n).padStart(2, '0');
  const announce = text => { $('announcement').textContent = text; };
  const syncBusyUI = () => { $('zoom').disabled = busy || pendingNavigation; };

  function hydrate(index) {
    const src = meta.pages[index]?.src;
    if (!src) return Promise.resolve();
    if (!loaded.has(index)) {
      loaded.set(index, new Promise((resolve, reject) => {
        const img = new Image(); img.onload = () => resolve(src); img.onerror = () => reject(new Error(`${index + 1}페이지 이미지를 불러오지 못했습니다.`)); img.src = src;
      }).catch(error => { loaded.delete(index); throw error; }));
    }
    return loaded.get(index).then(() => {
      document.querySelectorAll(`img[data-page="${index}"]`).forEach(img => { if (!img.hasAttribute('src')) img.src = src; });
    });
  }
  async function nearby(index) {
    const jobs = [];
    for (let i = Math.max(0, index - 2); i <= Math.min(meta.total - 1, index + 3); i++) jobs.push(hydrate(i));
    await Promise.all(jobs);
  }
  function backgroundLoad() {
    if (backgroundStarted || navigator.connection?.saveData) return;
    backgroundStarted = true;
    let i = 0;
    const step = async () => {
      if (i >= meta.total) return;
      try { await hydrate(i++); } catch (_) { /* Explicit navigation retries failed images. */ }
      setTimeout(step, 220);
    };
    setTimeout(step, 1400);
  }
  function pageNode(index) {
    const p = meta.pages[index], el = document.createElement('div');
    el.className = 'page'; el.dataset.index = index;
    if (p.kind === 'cover') el.dataset.density = 'hard';
    const img = document.createElement('img'); img.dataset.page = index;
    img.alt = `${p.label} · ${index + 1} / ${meta.total}`; img.draggable = false;
    img.width = p.width; img.height = p.height;
    // Set only cached/priority pages. Hidden leaves otherwise have no network request.
    if (loaded.has(index)) loaded.get(index).then(() => { img.src = p.src; }).catch(() => {});
    el.append(img); return el;
  }
  function update({ persist = hasNavigated } = {}) {
    const object = $('book-object');
    object.classList.toggle('front', current === 0); object.classList.toggle('back', current === meta.total - 1);
    object.classList.toggle('single', single); object.classList.toggle('double', !single);
    const pages = visible();
    const originalBlank = pages.some(i => meta.pages[i].label === '내지 1 (빈 면)');
    $('gesture-hint').textContent = originalBlank ? `내지 1p · 원본의 빈 면${single ? '' : ' (오른쪽)'}`
      : pages.every(i => meta.pages[i].kind === 'blank') ? meta.pages[current].label
      : flip ? '모서리를 넘겨 읽어보세요' : '버튼 또는 좌우 스와이프로 넘겨보세요';
    $('counter').innerHTML = `${pages.map(i => pad(i + 1)).join('–')} <span>/ ${pad(meta.total)}</span>`;
    $('prev').disabled = current === 0; $('next').disabled = pages.at(-1) >= meta.total - 1;
    $('page-range').value = current + 1; $('page-range').setAttribute('aria-valuetext', `${pages.map(i => i + 1).join('와 ')}페이지, 전체 ${meta.total}페이지`);
    $('mode').textContent = single ? 'SINGLE PAGE' : 'DOUBLE PAGE';
    $('view-mode').textContent = single ? '양면 보기' : '단면 보기';
    $('view-mode').setAttribute('aria-label', single ? '양면 펼침 보기로 전환' : '단면 보기로 전환');
    $('view-mode').setAttribute('aria-pressed', String(!single));
    const progress = current / (meta.total - 1);
    object.style.setProperty('--left-thickness', `${1 + progress * 5}px`);
    object.style.setProperty('--right-thickness', `${1 + (1 - progress) * 5}px`);
    if (!flip) drawPlain();
    nearby(current).catch(showError);
    if (persist) { try { localStorage.setItem(storageKey, String(current)); } catch (_) {} }
    document.title = `AIMAGE — ${current === 0 ? 'Photography and Camera' : `${current + 1}페이지`}`;
  }
  function drawPlain() {
    const root = $('book-mount').firstElementChild;
    if (!root) return;
    const pages = visible();
    root.replaceChildren(...pages.map(i => { const p = pageNode(i); if (pages.length === 1) p.classList.add('solo'); return p; }));
  }
  function layout() {
    if (!meta || $('zoom-dialog').open) return;
    const stage = $('stage'), style = getComputedStyle(stage);
    const width = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 12;
    const height = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 8;
    single = viewMode === 'single' || (viewMode === 'auto' && innerWidth < 600);
    pageH = Math.floor(Math.max(80, Math.min(height, width / (single ? 1 : 2) / meta.ratio, 920)));
    pageW = Math.floor(pageH * meta.ratio);
    const nextLayoutKey = `${pageW}:${pageH}:${single}:${reduced.matches}`;
    // An initial ResizeObserver notification can arrive after the reader is ready.
    // Keep existing touch targets alive when dimensions have not actually changed.
    if (nextLayoutKey === layoutKey) return;
    layoutKey = nextLayoutKey;
    const object = $('book-object');
    object.style.setProperty('--page-width', `${pageW}px`); object.style.setProperty('--page-height', `${pageH}px`);
    object.style.setProperty('--book-width', `${pageW * (single ? 1 : 2)}px`);
    const remembered = current;
    if (flip) { flip.destroy(); flip = null; }
    $('book-mount').replaceChildren();
    const root = document.createElement('div'); root.className = 'flip-book'; $('book-mount').append(root);
    if (window.St?.PageFlip && CSS.supports('transform', 'rotateY(30deg)') && !reduced.matches) {
      try {
        const pages = meta.pages.map((_, i) => pageNode(i)); root.append(...pages);
        flip = new St.PageFlip(root, { width: pageW, height: pageH, size: 'fixed', autoSize: false,
          usePortrait: true, showCover: true, startPage: remembered, drawShadow: true,
          maxShadowOpacity: .28, flippingTime: 780, mobileScrollSupport: false,
          swipeDistance: 28, useMouseEvents: true, showPageCorners: true, disableFlipByClick: false });
        flip.on('flip', event => { current = event.data; update(); });
        flip.on('changeState', event => { busy = event.data !== 'read'; syncBusyUI(); });
        flip.loadFromHTML(pages);
        single = flip.getOrientation() === 'portrait';
        current = flip.getCurrentPageIndex();
      } catch (error) {
        console.warn('Page turn unavailable; using image reader.', error);
        if (flip) { try { flip.destroy(); } catch (_) {} } flip = null;
        $('book-mount').replaceChildren(root); root.replaceChildren(); root.className = 'plain-book';
      }
    } else root.className = 'plain-book';
    if (!single && remembered !== 0 && remembered !== meta.total - 1) current = remembered % 2 ? remembered : remembered - 1;
    busy = false; syncBusyUI(); update({ persist: false });
  }
  function showError(error) {
    $('error').hidden = false; $('error').replaceChildren(document.createTextNode(error.message));
    const retry = document.createElement('button'); retry.textContent = '다시 불러오기'; retry.onclick = async () => {
      if (!layoutKey) { location.reload(); return; }
      $('error').hidden = true; try { await nearby(current); } catch (e) { showError(e); }
    }; $('error').append(retry);
  }
  async function go(target, animate = false) {
    if (!meta || busy || $('zoom-dialog').open) return;
    target = Math.max(0, Math.min(meta.total - 1, target));
    hasNavigated = true; $('error').hidden = true;
    const token = ++generation;
    pendingNavigation = true; syncBusyUI();
    try {
      await nearby(target);
      if (token !== generation) return;
      if (flip) { animate ? flip.flip(target, 'bottom') : flip.turnToPage(target); current = flip.getCurrentPageIndex(); }
      else current = !single && target > 0 && target < meta.total - 1 ? (target % 2 ? target : target - 1) : target;
      update();
    } catch (e) { showError(e); }
    finally { if (token === generation) { pendingNavigation = false; syncBusyUI(); } }
  }
  function next() { return go(single || current === 0 ? current + 1 : current + 2, true); }
  function prev() { return go(single ? current - 1 : Math.max(0, current - 2), true); }
  $('next').onclick = next; $('prev').onclick = prev; $('home').onclick = () => go(0);
  $('view-mode').onclick = () => { if (meta && !busy && !pendingNavigation) { viewMode = single ? 'spread' : 'single'; layout(); } };
  $('page-range').oninput = event => { event.target.setAttribute('aria-valuetext', `${event.target.value}페이지로 이동`); };
  $('page-range').onchange = event => go(Number(event.target.value) - 1);
  $('resume').onclick = () => { go(saved); $('resume').hidden = true; };
  document.addEventListener('keydown', event => {
    if (!meta || $('zoom-dialog').open || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); next(); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); prev(); }
    if (event.key === 'Home') { event.preventDefault(); go(0); }
    if (event.key === 'End') { event.preventDefault(); go(meta.total - 1); }
  });
  let resizeTimer;
  const resize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 160); };
  new ResizeObserver(resize).observe($('stage')); reduced.addEventListener('change', layout);
  $('fullscreen').onclick = async () => {
    try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); }
    catch (_) { announce('이 브라우저에서는 전체화면을 지원하지 않습니다.'); }
  };
  if (!document.fullscreenEnabled) $('fullscreen').hidden = true;
  document.addEventListener('fullscreenchange', () => { $('fullscreen').setAttribute('aria-label', document.fullscreenElement ? '전체화면 종료' : '전체화면 열기'); resize(); });

  // A separate modal owns zoom gestures, so panning/pinching can never turn a leaf.
  let zoom = 1.8, panX = 0, panY = 0, baseW = 0, baseH = 0, pointers = new Map(), pinch = null, lastTap = 0, multiTouch = false;
  function zoomTransform() {
    const vp = $('zoom-viewport');
    panX = Math.max(-Math.max(0, (baseW * zoom - vp.clientWidth) / 2), Math.min(Math.max(0, (baseW * zoom - vp.clientWidth) / 2), panX));
    panY = Math.max(-Math.max(0, (baseH * zoom - vp.clientHeight) / 2), Math.min(Math.max(0, (baseH * zoom - vp.clientHeight) / 2), panY));
    // Lay out at the actual zoomed size. Scaling a cached compositor layer can
    // magnify its low-resolution raster even after the HD image is available.
    $('zoom-content').style.width = `${baseW * zoom}px`;
    $('zoom-content').style.height = `${baseH * zoom}px`;
    $('zoom-content').style.transform = `translate(-50%, -50%) translate(${panX}px, ${panY}px)`;
    $('zoom-value').value = `${Math.round(zoom * 100)}%`; $('zoom-out').disabled = zoom <= 1; $('zoom-in').disabled = zoom >= 4;
  }
  function setZoom(value) { zoom = Math.max(1, Math.min(4, value)); zoomTransform(); }
  function sizeZoom() {
    const vp = $('zoom-viewport'), count = visible().length;
    baseH = Math.min(vp.clientHeight - 32, (vp.clientWidth - 32) / (meta.ratio * count)); baseW = baseH * meta.ratio * count;
    zoomTransform();
  }
  $('zoom').onclick = () => {
    if (!meta || busy || pendingNavigation) return;
    const pages = visible(); zoom = 1.8; panX = 0; panY = 0; $('zoom-content').replaceChildren();
    $('zoom-pages').textContent = pages.map(i => pad(i + 1)).join('–'); $('hd-loading').hidden = false;
    const jobs = pages.map(i => {
      const img = new Image(); img.src = meta.pages[i].src; img.alt = `${meta.pages[i].label} · ${i + 1}페이지`; img.draggable = false; $('zoom-content').append(img);
      return new Promise(resolve => { const hd = new Image(); hd.onload = () => { img.src = hd.src; resolve(); }; hd.onerror = () => { announce('고해상도 이미지 대신 기본 화질로 표시합니다.'); resolve(); }; hd.src = meta.pages[i].hd; });
    });
    if (typeof $('zoom-dialog').showModal === 'function') $('zoom-dialog').showModal(); else $('zoom-dialog').setAttribute('open', '');
    requestAnimationFrame(sizeZoom); Promise.all(jobs).then(() => { $('hd-loading').hidden = true; });
  };
  $('zoom-close').onclick = () => { if (typeof $('zoom-dialog').close === 'function') $('zoom-dialog').close(); else { $('zoom-dialog').removeAttribute('open'); layout(); } };
  $('zoom-dialog').addEventListener('close', () => { pointers.clear(); pinch = null; layout(); $('zoom').focus(); });
  $('zoom-in').onclick = () => setZoom(zoom + .4); $('zoom-out').onclick = () => setZoom(zoom - .4);
  new ResizeObserver(() => { if ($('zoom-dialog').open) sizeZoom(); }).observe($('zoom-viewport'));
  const distance = () => { const a = [...pointers.values()]; return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
  const vp = $('zoom-viewport');
  vp.addEventListener('pointerdown', e => { vp.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x:e.clientX, y:e.clientY }); if (pointers.size === 2) { multiTouch = true; pinch = { distance: distance(), zoom }; } });
  vp.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    const old = pointers.get(e.pointerId); pointers.set(e.pointerId, { x:e.clientX, y:e.clientY });
    if (pointers.size > 1 && pinch) setZoom(pinch.zoom * distance() / Math.max(1, pinch.distance));
    else { panX += e.clientX - old.x; panY += e.clientY - old.y; zoomTransform(); }
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => vp.addEventListener(name, e => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; }));
  vp.addEventListener('dblclick', () => setZoom(zoom > 2 ? 1 : 2.8));
  vp.addEventListener('touchend', e => {
    if (e.touches.length) return;
    if (multiTouch) { multiTouch = false; lastTap = 0; return; }
    if (e.changedTouches.length !== 1) return;
    const now = Date.now();
    if (now - lastTap < 280) { e.preventDefault(); setZoom(zoom > 2 ? 1 : 2.8); lastTap = 0; } else lastTap = now;
  }, { passive:false });
  vp.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom + (e.deltaY < 0 ? .15 : -.15)); }, { passive:false });
  // StPageFlip delays touch drag by 250ms. A measured, slower swipe can cross
  // the spine before that timer and choose the wrong leaf. Start the pinned
  // 2.0.7 public touch controller immediately and own touch completion here.
  let leafTouch = null;
  const leafPoint = touch => {
    const rect = flip.getUI().getDistElement().getBoundingClientRect();
    return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
  };
  $('stage').addEventListener('touchstart', e => {
    if (!flip || !e.target.closest('.page') || busy || e.touches.length !== 1) return;
    e.stopPropagation(); e.preventDefault();
    leafTouch = { x:e.touches[0].clientX, y:e.touches[0].clientY, instance:flip };
    hasNavigated = true; flip.startUserTouch(leafPoint(e.touches[0]));
  }, {capture:true, passive:false});
  $('stage').addEventListener('touchmove', e => {
    if (!leafTouch || leafTouch.instance !== flip || !e.touches.length) return;
    e.stopPropagation(); e.preventDefault();
    if (e.touches.length === 1) flip.userMove(leafPoint(e.touches[0]), true);
  }, {capture:true, passive:false});
  $('stage').addEventListener('touchend', e => {
    if (!leafTouch || leafTouch.instance !== flip || !e.changedTouches.length) return;
    e.stopPropagation(); e.preventDefault();
    const t = e.changedTouches[0], dx = t.clientX - leafTouch.x, dy = t.clientY - leafTouch.y;
    const swipe = Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy);
    flip.userStop(leafPoint(t), swipe);
    if (swipe) dx < 0 ? flip.flipNext('bottom') : flip.flipPrev('bottom');
    leafTouch = null;
  }, {capture:true, passive:false});
  $('stage').addEventListener('touchcancel', e => {
    if (leafTouch?.instance === flip && e.changedTouches.length) flip.userStop(leafPoint(e.changedTouches[0]));
    leafTouch = null;
  }, {capture:true, passive:true});
  let touchStart;
  $('stage').addEventListener('pointerdown', e => { if (e.target.closest('.page')) hasNavigated = true; }, {capture:true});
  $('stage').addEventListener('touchstart', e => { if (!flip && e.touches.length === 1) touchStart = { x:e.touches[0].clientX, y:e.touches[0].clientY }; }, { passive:true });
  $('stage').addEventListener('touchend', e => { if (flip || !touchStart) return; const dx = e.changedTouches[0].clientX - touchStart.x, dy = e.changedTouches[0].clientY - touchStart.y; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) dx < 0 ? next() : prev(); touchStart = null; }, { passive:true });

  fetch('pages.json').then(r => { if (!r.ok) throw new Error('매거진 정보를 불러오지 못했습니다.'); return r.json(); }).then(async data => {
    meta = data; saved = Math.min(saved, meta.total - 1); $('page-range').max = meta.total;
    await nearby(0); layout(); $('loading').hidden = true; backgroundLoad();
    if (saved > 0) { $('resume').hidden = false; $('resume').textContent = `이어서 보기 · ${saved + 1}p`; }
  }).catch(error => { $('loading').hidden = true; showError(error); });
})();
