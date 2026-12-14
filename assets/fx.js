/* 微动效：顶栏滚动联动 + 极淡的指针/触摸微光
   克制原则：桌面跟随一个很淡的径向光斑，触摸端只在按下处泛一圈涟漪；
   canvas 永远压在正文之下（z-index:-1），不遮挡文字，也不拦截任何点击。
   指针静止后光斑自动淡出并停掉 rAF，不吃常驻性能。 */
(function () {
  var doc = document;
  var root = doc.documentElement;

  /* ---------- 深 / 浅色主题 ---------- */
  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.4M12 19v2.4M2.6 12h2.4M19 12h2.4M5.4 5.4l1.7 1.7M16.9 16.9l1.7 1.7M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.4 14.2A8.6 8.6 0 1 1 9.8 3.6a6.9 6.9 0 0 0 10.6 10.6z"/></svg>';

  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function syncIcon() {
    var btn = doc.querySelector('.theme-btn');
    if (!btn) return;
    var dark = currentTheme() === 'dark';
    var thumb = btn.querySelector('.tb-thumb');
    if (thumb) thumb.innerHTML = dark ? SUN : MOON;
    btn.setAttribute('aria-checked', dark ? 'true' : 'false');
    btn.setAttribute('aria-label', dark ? '切换到浅色' : '切换到深色');
    btn.setAttribute('title', dark ? '切换到浅色' : '切换到深色');
  }

  function setTheme(t, remember) {
    if (t === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    if (remember) {
      try { localStorage.setItem('theme', t); } catch (e) {}
    }
    syncIcon();
  }

  function toggleTheme(e) {
    var t = currentTheme() === 'dark' ? 'light' : 'dark';
    var x = (e && e.clientX != null) ? e.clientX : window.innerWidth - 60;
    var y = (e && e.clientY != null) ? e.clientY : 40;
    var rm = false;
    try {
      rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (err) {}
    var vt = doc.startViewTransition;
    if (vt && !rm) {
      root.style.setProperty('--vt-x', x + 'px');
      root.style.setProperty('--vt-y', y + 'px');
      root.classList.add('vt-theme');
      var tr = vt.call(doc, function () { setTheme(t, true); });
      if (tr && tr.finished && tr.finished.then) {
        tr.finished.then(function () { root.classList.remove('vt-theme'); })
                   .catch(function () { root.classList.remove('vt-theme'); });
      } else {
        root.classList.remove('vt-theme');
      }
    } else {
      setTheme(t, true);
    }
  }

  (function mountThemeBtn() {
    var barIn = doc.querySelector('.bar-in');
    if (!barIn || doc.querySelector('.theme-btn')) { syncIcon(); return; }
    var btn = doc.createElement('button');
    btn.className = 'theme-btn';
    btn.type = 'button';
    btn.setAttribute('role', 'switch');
    btn.innerHTML = '<span class="tb-track"><span class="tb-thumb"></span></span>';
    barIn.appendChild(btn);
    btn.addEventListener('click', toggleTheme);
    syncIcon();
  })();

  /* ---------- 顶栏滚动联动 ---------- */
  var bar = doc.querySelector('.bar');
  if (bar) {
    var last = -1;
    var onScroll = function () {
      var y = window.pageYOffset || doc.documentElement.scrollTop || 0;
      var on = y > 8 ? 1 : 0;
      if (on !== last) {
        last = on;
        if (on) bar.classList.add('is-scrolled');
        else bar.classList.remove('is-scrolled');
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- 系统的减少动效设置 ---------- */
  var reduce = false;
  try {
    reduce = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {}
  if (reduce) return;

  /* ---------- 滚动进场 ----------
     首屏内的元素完全不动；视口外的块先挂 .rv，进入视口后转 .rv-in。
     三层兜底（观察器 + 滚动扫描 + 3 秒强制），任何一层失效都不会让内容消失。 */
  (function reveal() {
    var nodes = doc.querySelectorAll('.item, .card, .intro, .qbox, .hardbanner');
    if (!nodes.length) return;

    var vh = window.innerHeight || 800;
    var pending = [];
    var idx = 0;

    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.getBoundingClientRect().top < vh * 1.02) continue;
      el.style.setProperty('--rv-i', Math.min(idx, 5));
      el.classList.add('rv');
      pending.push(el);
      idx += 1;
    }
    if (!pending.length) return;

    function show(el) {
      if (el.classList.contains('rv-in')) return;
      el.classList.add('rv-in');
      el.classList.add('rv-done');
    }

    function sweep() {
      var h = window.innerHeight || 800;
      for (var j = 0; j < pending.length; j++) {
        var e = pending[j];
        if (e.getBoundingClientRect().top < h * 0.94) show(e);
      }
      var rest = [];
      for (var k = 0; k < pending.length; k++) {
        if (!pending[k].classList.contains('rv-in')) rest.push(pending[k]);
      }
      pending = rest;
      if (!pending.length) window.removeEventListener('scroll', onScroll);
    }

    var timer = null;
    function onScroll() {
      if (timer) return;
      timer = setTimeout(function () { timer = null; sweep(); }, 120);
    }

    if ('IntersectionObserver' in window) {
      try {
        var observer = new IntersectionObserver(function (entries) {
          for (var n = 0; n < entries.length; n++) {
            if (entries[n].isIntersecting) show(entries[n].target);
          }
        }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });
        for (var m = 0; m < pending.length; m++) observer.observe(pending[m]);
      } catch (err) {}
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    setTimeout(sweep, 3000);
  })();

  /* ---------- 设备类型 ---------- */
  var fine = false;
  try {
    fine = window.matchMedia &&
      window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  } catch (e) {}

  /* ---------- 微光层 ---------- */
  var cv = doc.createElement('canvas');
  cv.id = 'fx';
  cv.setAttribute('aria-hidden', 'true');
  doc.body.appendChild(cv);

  var cx = cv.getContext && cv.getContext('2d');
  if (!cx) return;

  var W = 0, H = 0, DPR = 1;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  var R = 250;                  /* 光斑半径 */
  var tx = W / 2, ty = H * 0.34;
  var x = tx, y = ty;
  var glow = 0;                 /* 0..1 当前亮度，静止后自然衰减 */
  var ripples = [];
  var running = false;

  function glowColor(alpha) {
    var dark = currentTheme() === 'dark';
    var base = dark ? '150,185,230' : '31,58,95';
    var k = dark ? 0.085 : 0.055;
    return 'rgba(' + base + ',' + (k * alpha).toFixed(4) + ')';
  }

  function drawGlow(alpha) {
    x += (tx - x) * 0.09;
    y += (ty - y) * 0.09;
    var g = cx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, glowColor(alpha));
    g.addColorStop(0.5, glowColor(alpha * 0.4));
    g.addColorStop(1, 'rgba(31,58,95,0)');
    cx.fillStyle = g;
    cx.fillRect(0, 0, W, H);
  }

  function drawRipples() {
    var dark = currentTheme() === 'dark';
    var base = dark ? '150,185,230' : '31,58,95';
    var k = dark ? 0.20 : 0.15;
    for (var i = ripples.length - 1; i >= 0; i--) {
      var r = ripples[i];
      r.t += 1;
      var p = r.t / r.dur;
      if (p >= 1) { ripples.splice(i, 1); continue; }
      var rad = 16 + p * 88;
      var a = (1 - p) * k;
      var rg = cx.createRadialGradient(r.x, r.y, 0, r.x, r.y, rad);
      rg.addColorStop(0, 'rgba(' + base + ',' + a.toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(' + base + ',0)');
      cx.fillStyle = rg;
      cx.beginPath();
      cx.arc(r.x, r.y, rad, 0, 6.2832);
      cx.fill();
    }
  }

  function frame() {
    cx.clearRect(0, 0, W, H);

    if (fine && glow > 0.004) {
      drawGlow(glow);
      glow *= 0.982;                 /* 指针不动时约 1.5s 淡出 */
      if (glow <= 0.004) glow = 0;
    }

    drawRipples();

    if (glow > 0 || ripples.length) {
      requestAnimationFrame(frame);
    } else {
      running = false;
      cx.clearRect(0, 0, W, H);
    }
  }

  function kick() {
    if (!running) { running = true; requestAnimationFrame(frame); }
  }

  if (fine) {
    window.addEventListener('pointermove', function (e) {
      tx = e.clientX;
      ty = e.clientY;
      if (glow < 1) glow = Math.min(1, glow + 0.35);
      kick();
    }, { passive: true });
  } else {
    doc.addEventListener('pointerdown', function (e) {
      ripples.push({ x: e.clientX, y: e.clientY, t: 0, dur: 42 });
      kick();
    }, { passive: true });
  }
})();
