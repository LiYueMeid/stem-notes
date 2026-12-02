/* 数理公式 · 图形动态化
   静态 SVG 已经是最终状态，这里只做两件事：
   1) 进入视口后让曲线“画”出来（.cv 的 dash 动画，CSS 控制）
   2) 按 data-anim 跑各自的小动画（点滑动、割线趋近、单位圆转、波形传播…）
   无 JS 或开启“减少动态效果”时，图保持静态，内容不缺。 */
(function () {
  'use strict';

  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function geoOf(svg) {
    var a = (svg.getAttribute('data-geo') || '').split(',').map(Number);
    return { pl: a[0], pt: a[1], iw: a[2], ih: a[3], x0: a[4], x1: a[5], y0: a[6], y1: a[7] };
  }

  function makeMap(M) {
    return {
      M: M,
      X: function (x) { return M.pl + (x - M.x0) / (M.x1 - M.x0) * M.iw; },
      Y: function (y) { return M.pt + (M.y1 - y) / (M.y1 - M.y0) * M.ih; }
    };
  }

  function n1(v) { return Math.round(v * 10) / 10; }

  /* 采样函数成 path，超出视窗就断笔 */
  function curveD(S, fn, a, b, n) {
    var M = S.M, d = '', pen = false, i, x, y;
    n = n || 160;
    for (i = 0; i <= n; i++) {
      x = a + (b - a) * i / n;
      y = fn(x);
      if (!isFinite(y) || y < M.y0 - 6 || y > M.y1 + 6) { pen = false; continue; }
      d += (pen ? ' L' : ' M') + n1(S.X(x)) + ',' + n1(S.Y(y));
      pen = true;
    }
    return d;
  }

  function headD(x1, y1, x2, y2, hs) {
    var ang = Math.atan2(y2 - y1, x2 - x1),
        bx = x2 - hs * Math.cos(ang), by = y2 - hs * Math.sin(ang),
        lx = bx + hs * 0.45 * Math.sin(ang), ly = by - hs * 0.45 * Math.cos(ang),
        rx = bx - hs * 0.45 * Math.sin(ang), ry = by + hs * 0.45 * Math.cos(ang);
    return 'M' + n1(x2) + ',' + n1(y2) + ' L' + n1(lx) + ',' + n1(ly) + ' L' + n1(rx) + ',' + n1(ry) + ' Z';
  }

  function makeTools(svg, S) {
    var cache = {};
    function el(id) {
      if (!(id in cache)) cache[id] = svg.querySelector('#' + id);
      return cache[id];
    }
    function setLine(id, x1, y1, x2, y2) {
      var e = el(id); if (!e) return;
      e.setAttribute('x1', n1(x1)); e.setAttribute('y1', n1(y1));
      e.setAttribute('x2', n1(x2)); e.setAttribute('y2', n1(y2));
    }
    function setDot(id, x, y) {
      var e = el(id); if (!e) return;
      e.setAttribute('cx', n1(x)); e.setAttribute('cy', n1(y));
    }
    function setArrow(id, x1, y1, x2, y2, hs) {
      var g = el(id); if (!g) return;
      var ln = g.querySelector('line'), hd = g.querySelector('.hd');
      if (ln) {
        ln.setAttribute('x1', n1(x1)); ln.setAttribute('y1', n1(y1));
        ln.setAttribute('x2', n1(x2)); ln.setAttribute('y2', n1(y2));
      }
      if (hd) hd.setAttribute('d', headD(x1, y1, x2, y2, hs || 8));
    }
    function setPath(id, d) { var e = el(id); if (e) e.setAttribute('d', d); }
    function setText(id, x, y, str) {
      var e = el(id); if (!e) return;
      if (x !== null) { e.setAttribute('x', n1(x)); e.setAttribute('y', n1(y)); }
      if (str !== undefined && str !== null) e.textContent = str;
    }
    function op(id, v) { var e = el(id); if (e) e.style.opacity = v; }
    return { el: el, line: setLine, dot: setDot, arrow: setArrow, path: setPath,
             text: setText, op: op };
  }

  /* 三角波：0→1→0，用在“来回”的动画上 */
  function tri(t, period) {
    var u = (t % period) / period;
    return u < 0.5 ? u * 2 : 2 - u * 2;
  }
  /* 缓入缓出 */
  function ease(u) { return 0.5 - 0.5 * Math.cos(Math.PI * u); }

  var TAU = Math.PI * 2, PI = Math.PI;

  /* ---------------- 每张图的动画 ---------------- */
  var ANIM = {

    quad: function (t, S, T) {
      var x = -3 + 6 * ease(tri(t, 7));
      T.line('q-sweep', S.X(x), S.M.pt, S.X(x), S.M.pt + S.M.ih);
      T.dot('q-d1', S.X(x), S.Y(x * x + 2.2));
      T.dot('q-d2', S.X(x), S.Y(x * x));
      T.dot('q-d3', S.X(x), S.Y(x * x - 2.2));
    },

    exp: function (t, S, T) {
      var x = -3 + 6 * ease(tri(t, 7)), y = Math.pow(2, x);
      var ok = y <= S.M.y1 - 0.15;
      T.op('e-dot', ok ? 1 : 0); T.op('e-gx', ok ? 1 : 0); T.op('e-gy', ok ? 1 : 0);
      if (!ok) return;
      T.dot('e-dot', S.X(x), S.Y(y));
      T.line('e-gx', S.X(x), S.M.pt + S.M.ih, S.X(x), S.Y(y));
      T.line('e-gy', S.M.pl, S.Y(y), S.X(x), S.Y(y));
    },

    log: function (t, S, T) {
      var x = 0.2 + 5.4 * ease(tri(t, 8)), y = Math.log(x);
      if (y < S.M.y0 + 0.1) { T.op('l-dot', 0); T.op('l-gx', 0); T.op('l-gy', 0); return; }
      T.op('l-dot', 1); T.op('l-gx', 1); T.op('l-gy', 1);
      T.dot('l-dot', S.X(x), S.Y(y));
      T.line('l-gx', S.X(x), S.M.pt + S.M.ih, S.X(x), S.Y(y));
      T.line('l-gy', S.M.pl, S.Y(y), S.X(x), S.Y(y));
    },

    sincos: function (t, S, T) {
      var x = -2.3 * PI + 4.6 * PI * tri(t, 9);
      T.line('s-sweep', S.X(x), S.M.pt, S.X(x), S.M.pt + S.M.ih);
      T.dot('s-d1', S.X(x), S.Y(Math.sin(x)));
      T.dot('s-d2', S.X(x), S.Y(Math.cos(x)));
    },

    tan: function (t, S, T) {
      var x = -1.5 * PI + 3 * PI * tri(t, 9), y = Math.tan(x), ok = Math.abs(y) < 4.0;
      T.op('t-dot', ok ? 1 : 0);
      T.line('t-sweep', S.X(x), S.M.pt, S.X(x), S.M.pt + S.M.ih);
      if (ok) T.dot('t-dot', S.X(x), S.Y(y));
    },

    unitcircle: function (t, S, T) {
      var th = TAU * ((t % 13) / 13), c = Math.cos(th), s = Math.sin(th);
      T.arrow('uc-arm', S.X(0), S.Y(0), S.X(c), S.Y(s), 8);
      T.arrow('uc-cosleg', S.X(0), S.Y(0), S.X(c), S.Y(0), 7);
      T.arrow('uc-sinleg', S.X(c), S.Y(0), S.X(c), S.Y(s), 7);
      var tn = Math.tan(th), ok = Math.abs(tn) < 2.5;
      T.op('uc-tan', ok ? 1 : 0); T.op('uc-lab-tan', ok ? 1 : 0);
      if (ok) {
        T.arrow('uc-tan', S.X(1), S.Y(0), S.X(1), S.Y(tn), 7);
        T.text('uc-lab-tan', S.X(1.06), S.Y(tn / 2), 'tan θ');
      }
      // 角弧 r=0.32
      var d = '', i, n = 36;
      for (i = 0; i <= n; i++) {
        var a = th * i / n;
        d += (i ? ' L' : ' M') + n1(S.X(0.32 * Math.cos(a))) + ',' + n1(S.Y(0.32 * Math.sin(a)));
      }
      T.path('uc-arc', d);
      T.dot('uc-dot', S.X(c), S.Y(s));
      // 贴边的标签会挤在一起，短了就藏起来
      var showCos = Math.abs(c) > 0.22, showSin = Math.abs(s) > 0.22;
      T.op('uc-lab-cos', showCos ? 1 : 0);
      T.op('uc-lab-sin', showSin ? 1 : 0);
      if (showCos) T.text('uc-lab-cos', S.X(c / 2), S.Y(-0.17), 'cos θ');
      if (showSin) T.text('uc-lab-sin', S.X(c) - 5, S.Y(s / 2), 'sin θ');
      var xy = T.el('uc-lab-xy');
      if (xy) {
        var right = c >= 0;
        xy.setAttribute('text-anchor', right ? 'start' : 'end');
        T.text('uc-lab-xy', S.X(c) + (right ? 7 : -7), S.Y(s) - 9, '(cos θ, sin θ)');
      }
      T.text('uc-lab-th', S.X(0.44 * Math.cos(th / 2)), S.Y(0.44 * Math.sin(th / 2)), 'θ');
    },

    wave: function (t, S, T) {
      var ph = TAU * (t / 7);
      T.path('w-blue', curveD(S, function (x) { return Math.sin(x + PI / 3 - ph); }, -2.1 * PI, 2.1 * PI));
      T.path('w-red', curveD(S, function (x) { return 2 * Math.sin(2 * x + PI / 3 - 2 * ph); }, -2.1 * PI, 2.1 * PI));
    },

    secant: function (t, S, T) {
      var xb = 1.06 + 1.34 * ease(tri(t, 8));
      var ya = 1, yb = xb * xb;
      T.line('sc-line', S.X(1), S.Y(ya), S.X(xb), S.Y(yb));
      T.dot('sc-b', S.X(xb), S.Y(yb));
      T.text('sc-lab-b', S.X(xb) + 6, S.Y(yb) - 8, 'B');
    },

    cubic: function (t, S, T) {
      var x = -1.55 + 3.1 * ease(tri(t, 9));   // 限制在 f′(x) 仍在画面内的区间
      var y = x * x * x - 3 * x, y2 = 3 * x * x - 3;
      T.line('cb-guide', S.X(x), S.M.pt, S.X(x), S.M.pt + S.M.ih);
      T.dot('cb-p', S.X(x), S.Y(y));
      T.dot('cb-d', S.X(x), S.Y(y2));
    },

    quadrange: function (t, S, T) {
      var a = 2.4 * ease(tri(t, 9));
      T.path('qr-curve', curveD(S, function (x) { return x * x - 2 * a * x; }, -0.6, 3.9, 140));
      T.line('qr-axis', S.X(a), S.M.pt, S.X(a), S.M.pt + S.M.ih);
      T.text('qr-lab', S.X(a) + 6, S.Y(2.2), 'a = ' + a.toFixed(2));
    },

    ellipse: function (t, S, T) {
      var u = TAU * ((t % 12) / 12), P = [3 * Math.cos(u), 2 * Math.sin(u)];
      T.line('el-r1', S.X(-2.236), S.Y(0), S.X(P[0]), S.Y(P[1]));
      T.line('el-r2', S.X(2.236), S.Y(0), S.X(P[0]), S.Y(P[1]));
      T.dot('el-p', S.X(P[0]), S.Y(P[1]));
      T.text('el-lab-p', S.X(P[0]) + 7, S.Y(P[1]) - 8, 'P');
    },

    hyperbola: function (t, S, T) {
      var y = -3.4 + 6.8 * ease(tri(t, 11));
      var x = 2 * Math.sqrt(1 + (y / 1.5) * (y / 1.5));
      T.line('hy-r1', S.X(-2.5), S.Y(0), S.X(x), S.Y(y));
      T.line('hy-r2', S.X(2.5), S.Y(0), S.X(x), S.Y(y));
      T.dot('hy-p', S.X(x), S.Y(y));
      T.text('hy-lab-p', S.X(x) + 8, S.Y(y) - 8, 'P');
    },

    parabola: function (t, S, T) {
      var y = -3.2 + 6.4 * ease(tri(t, 9)), x = y * y / 4;
      T.line('pb-f', S.X(1), S.Y(0), S.X(x), S.Y(y));
      T.line('pb-d', S.X(-1), S.Y(y), S.X(x), S.Y(y));
      T.dot('pb-q', S.X(-1), S.Y(y));
      T.dot('pb-p', S.X(x), S.Y(y));
      T.text('pb-lab-p', S.X(x) + 6, S.Y(y) - 10, 'P');
    },

    distance: function (t, S, T) {
      var x0 = 1.0 + 3.4 * ease(tri(t, 9)), y0 = 2.6;
      var d3 = (3 * x0 + 4 * y0 - 6) / 25;
      var Q = [x0 - 3 * d3, y0 - 4 * d3];
      var dd = Math.abs(3 * x0 + 4 * y0 - 6) / 5;
      T.line('ds-l', S.X(x0), S.Y(y0), S.X(Q[0]), S.Y(Q[1]));
      T.dot('ds-p', S.X(x0), S.Y(y0));
      T.dot('ds-q', S.X(Q[0]), S.Y(Q[1]));
      T.text('ds-lab-p', S.X(x0) + 6, S.Y(y0) - 10, 'P(x0, y0)');
      T.text('ds-lab-q', S.X(Q[0]) - 6, S.Y(Q[1]) - 14, '垂足');
      T.text('ds-val', S.X(Q[0]) + 10, S.Y(Q[1]) + 22, 'd = ' + dd.toFixed(2));
    },

    circline: function (t, S, T) {
      var y = 0.3 + 1.55 * (1 - ease(tri(t, 9))), d = Math.abs(y);
      T.line('cc-line', S.X(-2.2), S.Y(y), S.X(2.2), S.Y(y));
      T.line('cc-seg', S.X(0), S.Y(0), S.X(0), S.Y(y));
      var txt = d > 1.02 ? 'd > r 相离' : (d > 0.98 ? 'd = r 相切' : 'd < r 相交');
      T.text('cc-lab', S.X(2.15), S.Y(y) - 9, txt);
    },

    vector: function (t, S, T) {
      var ph = (22 + 66 * ease(tri(t, 10))) * PI / 180;
      var r = 2.416, b = [r * Math.cos(ph), r * Math.sin(ph)], a = [2.4, 0.8];
      var sum = [a[0] + b[0], a[1] + b[1]];
      T.arrow('vc-b', S.X(0), S.Y(0), S.X(b[0]), S.Y(b[1]), 8);
      T.arrow('vc-s', S.X(0), S.Y(0), S.X(sum[0]), S.Y(sum[1]), 8);
      T.arrow('vc-e1', S.X(a[0]), S.Y(a[1]), S.X(sum[0]), S.Y(sum[1]), 7);
      T.arrow('vc-e2', S.X(b[0]), S.Y(b[1]), S.X(sum[0]), S.Y(sum[1]), 7);
      T.text('vc-lab-b', S.X(b[0] * 0.42) - 8, S.Y(b[1] * 0.52), 'b');
      T.text('vc-lab-s', S.X(sum[0] * 0.62) + 6, S.Y(sum[1] * 0.66) + 4, 'a + b');
    },

    normal: function (t, S, T) {
      var sg = 0.55 + 1.15 * ease(tri(t, 10));
      T.path('nm-curve', curveD(S, function (x) {
        return Math.exp(-x * x / (2 * sg * sg)) / (sg * Math.sqrt(TAU));
      }, -5, 5, 200));
      var peak = 1 / (sg * Math.sqrt(TAU));
      T.text('nm-lab', S.X(0), S.Y(peak) - 10, 'σ = ' + sg.toFixed(2));
    },


    /* ---- 物理/化学图 ---- */
    vt: function (t, S, T) {
      var tt = 0.2 + 2.8 * tri(t, 6), v = 0.4 + 1.4 * tt;
      T.line('vt-t', S.X(tt), S.Y(0), S.X(tt), S.Y(5.2));
      T.dot('vt-dot', S.X(tt), S.Y(v));
      T.path('vt-area', 'M' + n1(S.X(0)) + ',' + n1(S.Y(0)) +
        ' L' + n1(S.X(tt)) + ',' + n1(S.Y(0)) +
        ' L' + n1(S.X(tt)) + ',' + n1(S.Y(v)) +
        ' L' + n1(S.X(0)) + ',' + n1(S.Y(0.4)) + ' Z');
    },

    projectile: function (t, S, T) {
      var x = 0.2 + 6.0 * tri(t, 6), y = 4.6 - 0.115 * x * x, vy = -0.23 * x;
      T.dot('pj-dot', S.X(x), S.Y(y));
      T.arrow('pj-vx', S.X(x), S.Y(y), S.X(x + 0.9), S.Y(y), 7);
      T.arrow('pj-vy', S.X(x), S.Y(y), S.X(x), S.Y(y + vy * 1.1), 7);
      T.arrow('pj-v', S.X(x), S.Y(y), S.X(x + 0.9), S.Y(y + vy * 1.1), 7);
      T.text('pj-lvx', S.X(x + 0.95), S.Y(y) + 6, 'vx');
      T.text('pj-lvy', S.X(x + 0.08), S.Y(y + vy * 0.55), 'vy');
      T.text('pj-lv', S.X(x + 0.66), S.Y(y + vy * 0.5) - 12, 'v');
    },

    energy: function (t, S, T) {
      var h = 0.3 + 4.1 * tri(t, 8);
      T.line('en-guide', S.X(h), S.Y(0.3), S.X(h), S.Y(5.45));
      T.dot('en-ep', S.X(h), S.Y(5.0 - h));
      T.dot('en-ek', S.X(h), S.Y(0.4 + h));
    },

    pv: function (t, S, T) {
      var V = 1.2 + 4.4 * tri(t, 8), p = 5.4 / V;
      T.line('pv-gy', S.X(V), S.Y(0.3), S.X(V), S.Y(5.9));
      T.line('pv-gx', S.X(0.3), S.Y(p), S.X(V), S.Y(p));
      T.dot('pv-dot', S.X(V), S.Y(p));
    },

    rate: function (t, S, T) {
      var tt = 0.3 + 9.0 * tri(t, 10);
      var vf = 5.6 - 4.9 * (1 - Math.exp(-tt / 1.5));
      var vr = 0.7 + 4.0 * (1 - Math.exp(-tt / 1.5));
      T.line('rt-t', S.X(tt), S.Y(0.3), S.X(tt), S.Y(6.2));
      T.dot('rt-a', S.X(tt), S.Y(vf));
      T.dot('rt-b', S.X(tt), S.Y(vr));
    },

    trend: function (t, S, T) {
      var pts = [[3, 5.6], [4, 4.7], [5, 4.2], [6, 3.6], [7, 3.2], [8, 3.0], [9, 2.8]];
      var i = Math.floor(t / 0.9) % pts.length;
      T.dot('tr-ring', S.X(pts[i][0]), S.Y(pts[i][1]));
    },

    auxangle: function (t, S, T) {
      var ph = TAU * (t / 8);
      T.path('ax-sin', curveD(S, function (x) { return Math.sin(x - ph); }, -2.1 * PI, 2.1 * PI));
      T.path('ax-cos', curveD(S, function (x) { return Math.cos(x - ph); }, -2.1 * PI, 2.1 * PI));
      T.path('ax-sum', curveD(S, function (x) { return Math.sqrt(3) * Math.sin(x - ph) + Math.cos(x - ph); }, -2.1 * PI, 2.1 * PI));
    }
  };

  /* ---------------- 调度 ---------------- */
  var items = [];
  var draws = [];
  window.__figErrs = [];
  window.addEventListener('error', function (e) {
    window.__figErrs.push(String(e.message) + ' @' + (e.filename || '') + ':' + (e.lineno || ''));
  });

  function start(svg) {
    var name = svg.getAttribute('data-anim');
    var fn = ANIM[name];
    svg.classList.add('on');
    // 曲线描边：由 JS 逐段推 dashoffset，无 JS / 出错时图就是完整画好的
    var cvs = svg.querySelectorAll('path.cv');
    [].forEach.call(cvs, function (p2, i) {
      p2.style.strokeDasharray = '1';
      p2.style.strokeDashoffset = '1';
      draws.push({ el: p2, t0: 0, delay: i * 0.11, dur: 0.95 });
    });
    // 兜底：万一 rAF 不跑（某些截图/节能环境），3.6 秒后直接给出完整曲线
    if (cvs.length) setTimeout(function () {
      [].forEach.call(cvs, function (p2) {
        p2.style.strokeDasharray = '';
        p2.style.strokeDashoffset = '';
      });
    }, 3600);
    if (!fn) return null;
    var S = makeMap(geoOf(svg));
    var T = makeTools(svg, S);

    var seed = items.length * 0.7;
    var it = { svg: svg, fn: fn, S: S, T: T, t: seed, visible: false, last: 0 };
    items.push(it);
    fn(it.t, S, T);
    return it;
  }

  function frame(now) {
    var hidden = document.hidden;
    for (var i = 0; i < items.length; i++) {
      if (hidden) { items[i].last = now; continue; }
      var it = items[i];
      if (!it.visible) { it.last = now; continue; }
      var dt = it.last ? Math.min(0.05, (now - it.last) / 1000) : 0;
      it.last = now;
      it.t += dt;
      try { it.fn(it.t, it.S, it.T); } catch (e) { it.visible = false; }
    }
    if (hidden) return requestAnimationFrame(frame);
    for (var j = draws.length - 1; j >= 0; j--) {
      var dj = draws[j];
      if (!dj.t0) dj.t0 = now;
      var u = (now - dj.t0) / 1000 - dj.delay;
      if (u <= 0) continue;
      if (u >= dj.dur) {
        dj.el.style.strokeDashoffset = '0';
        draws.splice(j, 1);
        continue;
      }
      dj.el.style.strokeDashoffset = String(1 - ease(u / dj.dur));
    }
    requestAnimationFrame(frame);
  }

  function boot() {
    var figs = document.querySelectorAll('svg.figsvg');
    if (!figs.length) return;

    // 曲线描边依次出现（先打 js 标记，无 JS 时图就是完整画好的）
    [].forEach.call(figs, function (svg) {
      svg.classList.add('js');
      var cvs = svg.querySelectorAll('path.cv');
      [].forEach.call(cvs, function (p, i) {
        p.style.animationDelay = (0.12 * i).toFixed(2) + 's';
      });
    });

    if (reduce || !('IntersectionObserver' in window)) {
      [].forEach.call(figs, function (svg) { svg.classList.add('on'); });
      requestAnimationFrame(frame);
      return;
    }

    var bySvg = new WeakMap();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var svg = en.target;
        var it = bySvg.get(svg);
        if (en.isIntersecting) {
          if (!it) { it = start(svg); bySvg.set(svg, it); }
          if (it) { it.visible = true; it.last = 0; }
          else svg.classList.add('on');
        } else if (it) {
          it.visible = false;
        }
      });
    }, { threshold: 0.28 });

    [].forEach.call(figs, function (svg) { io.observe(svg); });

    requestAnimationFrame(frame);
  }

  /* 调试/截图用：把所有图钉到同一时刻渲染一帧（不影响正常浏览） */
  window.__figStepAt = function (sec) {
    items.forEach(function (it) {
      it.visible = true;
      it.t = sec;
      try { it.fn(it.t, it.S, it.T); } catch (e) {}
    });
  };

  /* 自检：把所有图在不同时刻跑一遍，返回报错列表 */
  window.__figDebug = function () {
    return { items: items.length, figs: document.querySelectorAll('svg.figsvg').length,
             errs: window.__figErrs };
  };

  window.__figCheck = function () {
    var errs = [];
    items.forEach(function (it) {
      for (var t = 0.5; t < 14; t += 0.6) {
        it.t = t;
        try { it.fn(it.t, it.S, it.T); } catch (e) {
          errs.push(it.svg.getAttribute('data-name') + '@' + t.toFixed(1) + ': ' + e.message);
          break;
        }
      }
    });
    return errs;
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
