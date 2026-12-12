/* 微动效：顶栏滚动联动 + 极淡的指针/触摸微光
   克制原则：桌面跟随一个很淡的径向光斑，触摸端只在按下处泛一圈涟漪；
   canvas 永远压在正文之下（z-index:-1），不遮挡文字，也不拦截任何点击。
   指针静止后光斑自动淡出并停掉 rAF，不吃常驻性能。 */
(function () {
  var doc = document;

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

  function drawGlow(alpha) {
    x += (tx - x) * 0.09;
    y += (ty - y) * 0.09;
    var g = cx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, 'rgba(31,58,95,' + (0.055 * alpha).toFixed(4) + ')');
    g.addColorStop(0.5, 'rgba(31,58,95,' + (0.022 * alpha).toFixed(4) + ')');
    g.addColorStop(1, 'rgba(31,58,95,0)');
    cx.fillStyle = g;
    cx.fillRect(0, 0, W, H);
  }

  function drawRipples() {
    for (var i = ripples.length - 1; i >= 0; i--) {
      var r = ripples[i];
      r.t += 1;
      var p = r.t / r.dur;
      if (p >= 1) { ripples.splice(i, 1); continue; }
      var rad = 16 + p * 88;
      var a = (1 - p) * 0.15;
      var rg = cx.createRadialGradient(r.x, r.y, 0, r.x, r.y, rad);
      rg.addColorStop(0, 'rgba(31,58,95,' + a.toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(31,58,95,0)');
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
