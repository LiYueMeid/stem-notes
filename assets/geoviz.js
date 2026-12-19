/* 地理交互图示：太阳高度与昼夜长短（2D 曲线 + 按需加载的 Three.js 3D 地球）。
   没有脚本或 WebGL 不可用时保留页面里的静态 SVG 回退。 */
(function () {
  'use strict';
  if (window.__geoViz) return;
  window.__geoViz = true;

  var THREE_URL = 'assets/three.min.js';
  var threePromise = null;

  function loadThree() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (threePromise) return threePromise;
    threePromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = THREE_URL;
      s.async = true;
      s.onload = function () {
        if (window.THREE) resolve(window.THREE);
        else reject(new Error('THREE missing'));
      };
      s.onerror = function () { reject(new Error('THREE load failed')); };
      document.head.appendChild(s);
    });
    return threePromise;
  }

  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function solarAltitude(lat, dec, time) {
    var phi = lat * D2R, delta = dec * D2R;
    var H = (time - 12) * 15 * D2R;
    var s = Math.sin(phi) * Math.sin(delta) +
            Math.cos(phi) * Math.cos(delta) * Math.cos(H);
    return Math.asin(clamp(s, -1, 1)) * R2D;
  }

  function dayInfo(lat, dec) {
    var phi = lat * D2R, delta = dec * D2R;
    var c = -Math.tan(phi) * Math.tan(delta);
    if (c <= -1) return { polar: 'day', length: 24, sunrise: null, sunset: null };
    if (c >= 1) return { polar: 'night', length: 0, sunrise: null, sunset: null };
    var H0 = Math.acos(c) * R2D;
    return { polar: null, length: 2 * H0 / 15, sunrise: 12 - H0 / 15, sunset: 12 + H0 / 15 };
  }

  function fmtLat(v) {
    if (Math.abs(v) < 0.05) return '0°';
    return (Math.round(Math.abs(v) * 10) / 10) + '°' + (v > 0 ? 'N' : 'S');
  }
  function fmtDec(v) {
    if (Math.abs(v) < 0.05) return '0°';
    return (Math.round(Math.abs(v) * 10) / 10) + '°' + (v > 0 ? 'N' : 'S');
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(t) {
    t = ((t % 24) + 24) % 24;
    var hh = Math.floor(t);
    var mm = Math.round((t - hh) * 60);
    if (mm === 60) { hh = (hh + 1) % 24; mm = 0; }
    return pad2(hh) + ':' + pad2(mm);
  }
  function fmtAngle(deg) {
    var sign = deg < 0 ? '−' : '';
    deg = Math.abs(deg);
    var d = Math.floor(deg + 1e-7);
    var m = Math.round((deg - d) * 60);
    if (m === 60) { d += 1; m = 0; }
    return sign + d + '°' + pad2(m) + '′';
  }

  function build(fig) {
    if (fig.dataset.ready) return;
    fig.dataset.ready = '1';

    var state = {
      lat: 40, dec: 23.5, time: 12,
      view: '2d', playing: false,
      three: null
    };

    fig.classList.add('is-enhanced');
    fig.innerHTML =
      '<div class="viz-head"><span class="viz-tag">交互演示</span><h4>太阳高度与昼夜长短</h4>' +
      '<span class="viz-sub">拖动参数，2D 曲线和 3D 地球一起变化</span></div>' +
      '<div class="viz-controls">' +
        '<label class="viz-field"><span class="vf-label">观测点纬度 <output data-out="lat"></output></span>' +
          '<input type="range" data-k="lat" min="-80" max="80" step="1" value="40" aria-label="观测点纬度"></label>' +
        '<label class="viz-field"><span class="vf-label">太阳直射点 <output data-out="dec"></output></span>' +
          '<input type="range" data-k="dec" min="-23.5" max="23.5" step="0.5" value="23.5" aria-label="太阳直射点纬度"></label>' +
        '<div class="viz-season"><span class="vf-label">节气</span><div>' +
          '<button type="button" data-season="0">春分/秋分</button>' +
          '<button type="button" data-season="23.5" class="on">夏至</button>' +
          '<button type="button" data-season="-23.5">冬至</button></div></div>' +
        '<label class="viz-field"><span class="vf-label">地方时 <output data-out="time"></output></span>' +
          '<input type="range" data-k="time" min="0" max="24" step="0.25" value="12" aria-label="地方时"></label>' +
        '<button type="button" class="viz-play" data-act="play">▶ 播放一天</button>' +
      '</div>' +
      '<div class="viz-toolbar">' +
        '<div class="viz-tabs" role="tablist" aria-label="视图切换">' +
          '<button type="button" class="on" data-view="2d" role="tab" aria-selected="true">2D 太阳高度曲线</button>' +
          '<button type="button" data-view="3d" role="tab" aria-selected="false">3D 地球</button>' +
        '</div>' +
        '<button type="button" class="viz-reset" data-act="reset" hidden>重置视角</button>' +
        '<span class="viz-tip3d" hidden>拖动旋转 · 滚轮缩放</span>' +
      '</div>' +
      '<div class="viz-stage">' +
        '<canvas class="viz-canvas2d" aria-label="太阳高度随地方时变化的曲线"></canvas>' +
        '<div class="viz-3d" hidden></div>' +
        '<div class="viz-loading" hidden>正在加载 3D 视图…</div>' +
        '<div class="viz-error" hidden></div>' +
      '</div>' +
      '<div class="viz-readout">' +
        '<div class="viz-ro"><span>正午太阳高度</span><b data-out="noon"></b></div>' +
        '<div class="viz-ro"><span>昼长</span><b data-out="day"></b></div>' +
        '<div class="viz-ro"><span>日出 / 日落</span><b data-out="rise"></b></div>' +
        '<div class="viz-ro"><span>当前太阳高度</span><b data-out="alt"></b></div>' +
      '</div>' +
      '<figcaption>同一组参数同时驱动左边曲线和 3D 地球。正午太阳高度 <b>H = 90° − |当地纬度 − 直射点纬度|</b>；' +
      '太阳高度低于 0° 表示太阳在地平线下。3D 视图里黄色球是太阳，红点是观测点，亮色环是晨昏线。</figcaption>';

    var figEl = fig;
    var stage = figEl.querySelector('.viz-stage');
    var canvas = figEl.querySelector('.viz-canvas2d');
    var ctx = canvas.getContext('2d');
    var box3d = figEl.querySelector('.viz-3d');
    var loading = figEl.querySelector('.viz-loading');
    var errorBox = figEl.querySelector('.viz-error');
    var resetBtn = figEl.querySelector('.viz-reset');
    var tip3d = figEl.querySelector('.viz-tip3d');
    var playBtn = figEl.querySelector('[data-act="play"]');
    var inputs = {};
    [].forEach.call(figEl.querySelectorAll('input[data-k]'), function (el) { inputs[el.getAttribute('data-k')] = el; });
    var outs = {};
    [].forEach.call(figEl.querySelectorAll('[data-out]'), function (el) { outs[el.getAttribute('data-out')] = el; });

    function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

    function updateOutputs() {
      var info = dayInfo(state.lat, state.dec);
      var noon = 90 - Math.abs(state.lat - state.dec);
      var alt = solarAltitude(state.lat, state.dec, state.time);
      var noons = state.lat + state.dec > 90 || state.lat + state.dec < -90; // not exactly; use noon<0
      outs.lat.textContent = fmtLat(state.lat);
      outs.dec.textContent = fmtDec(state.dec);
      outs.time.textContent = fmtTime(state.time);
      if (noon < 0) outs.noon.textContent = '极夜';
      else outs.noon.textContent = fmtAngle(noon);
      if (info.polar === 'day') outs.day.textContent = '24 小时（极昼）';
      else if (info.polar === 'night') outs.day.textContent = '0 小时（极夜）';
      else outs.day.textContent = info.length.toFixed(1) + ' 小时';
      if (info.polar === 'day') outs.rise.textContent = '极昼，无日出日落';
      else if (info.polar === 'night') outs.rise.textContent = '极夜，无日出日落';
      else outs.rise.textContent = fmtTime(info.sunrise) + ' / ' + fmtTime(info.sunset);
      if (alt < 0) outs.alt.textContent = '地平线下 ' + Math.abs(alt).toFixed(1) + '°';
      else outs.alt.textContent = alt.toFixed(1) + '°';
      outs.noon.setAttribute('data-polar', noon < 0 ? '1' : '0');
    }

    function draw2d() {
      var cssW = canvas.clientWidth, cssH = canvas.clientHeight;
      if (!cssW || !cssH) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var dark = isDark();
      var C = dark ? {
        bg: '#1c1b18', grid: 'rgba(255,255,255,.09)', text: '#b8b0a2', dim: '#8c8578',
        day: 'rgba(226,170,82,.13)', night: 'rgba(78,102,136,.20)',
        line: '#8fb4d8', sun: '#ffd27a', accent: '#ff9b6b'
      } : {
        bg: '#fffdf8', grid: 'rgba(31,58,95,.09)', text: '#6b6457', dim: '#9c9484',
        day: 'rgba(226,170,82,.13)', night: 'rgba(78,102,136,.13)',
        line: '#1f4e8c', sun: '#d39a2c', accent: '#b05a4a'
      };
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, cssW, cssH);
      var padL = 44, padR = 16, padT = 28, padB = 30;
      var x0 = padL, y0 = padT, w = Math.max(10, cssW - padL - padR), h = Math.max(10, cssH - padT - padB);
      function X(t) { return x0 + t / 24 * w; }
      function Y(a) { return y0 + (90 - a) / 180 * h; }

      // 昼夜底色（地平线上为白昼，下方为夜晚）
      ctx.fillStyle = C.day;
      ctx.fillRect(x0, y0, w, Y(0) - y0);
      ctx.fillStyle = C.night;
      ctx.fillRect(x0, Y(0), w, y0 + h - Y(0));

      ctx.save();
      ctx.font = '11px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = C.text;
      ctx.fillText('白昼', x0 + 8, y0 + 6);
      ctx.fillStyle = C.dim;
      ctx.fillText('黑夜', x0 + 8, Y(0) + 8);
      ctx.restore();

      ctx.lineWidth = 1;
      ctx.font = '11px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      [-90, -60, -30, 0, 30, 60, 90].forEach(function (a) {
        ctx.strokeStyle = a === 0 ? C.dim : C.grid;
        ctx.setLineDash(a === 0 ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(x0, Y(a));
        ctx.lineTo(x0 + w, Y(a));
        ctx.stroke();
        ctx.fillStyle = a === 0 ? C.text : C.dim;
        ctx.fillText(a + '°', x0 - 7, Y(a));
      });
      ctx.setLineDash([]);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [0, 6, 12, 18, 24].forEach(function (t) {
        ctx.strokeStyle = C.grid;
        ctx.beginPath();
        ctx.moveTo(X(t), y0);
        ctx.lineTo(X(t), y0 + h);
        ctx.stroke();
        ctx.fillStyle = C.dim;
        ctx.fillText(t + ':00', X(t), y0 + h + 7);
      });

      // 曲线
      var pts = [];
      for (var t = 0; t <= 24; t += 0.1) {
        pts.push([X(t), Y(solarAltitude(state.lat, state.dec, t))]);
      }
      ctx.beginPath();
      pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // 当前时刻竖线与点
      var alt = solarAltitude(state.lat, state.dec, state.time);
      var px = X(state.time), py = Y(alt);
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, y0);
      ctx.lineTo(px, y0 + h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = C.sun;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = C.bg;
      ctx.lineWidth = 2;
      ctx.stroke();

      // 日出日落标记
      var info = dayInfo(state.lat, state.dec);
      if (!info.polar) {
        [info.sunrise, info.sunset].forEach(function (rt) {
          ctx.strokeStyle = C.text;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(X(rt), Y(0) - 4);
          ctx.lineTo(X(rt), Y(0) + 4);
          ctx.stroke();
        });
      }
      // 左上角标题
      ctx.fillStyle = C.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '12px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.fillText('太阳高度角（°）', 12, 5);
      ctx.textAlign = 'right';
      ctx.fillStyle = C.dim;
      ctx.fillText('横轴：地方时（小时）', cssW - 12, 5);
    }

    // ---------- 3D ----------
    function build3d() {
      var THREE = window.THREE;
      var W = box3d.clientWidth || stage.clientWidth;
      var H = box3d.clientHeight || stage.clientHeight;
      if (!W || !H) return;

      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 100);
      var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(W, H, false);
      renderer.domElement.setAttribute('aria-label', '可拖动旋转的三维地球示意');
      box3d.appendChild(renderer.domElement);

      var sunDir = new THREE.Vector3(1, 0, 0);
      var sphereGeo = new THREE.SphereGeometry(1, 64, 48);
      var sphereMat = new THREE.ShaderMaterial({
        uniforms: { sunDir: { value: new THREE.Vector3(1, 0, 0) } },
        vertexShader: 'varying vec3 vN; void main(){ vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 sunDir; varying vec3 vN; void main(){ float d = dot(normalize(vN), normalize(sunDir)); float k = smoothstep(-0.08, 0.10, d); vec3 night = vec3(0.06, 0.10, 0.19); vec3 day = vec3(0.26, 0.50, 0.68); gl_FragColor = vec4(mix(night, day, k), 1.0); }'
      });
      var earth = new THREE.Mesh(sphereGeo, sphereMat);
      scene.add(earth);

      // 经纬网
      var gridMat = new THREE.LineBasicMaterial({ color: 0xcfe2f2, transparent: true, opacity: 0.28 });
      var eqMat = new THREE.LineBasicMaterial({ color: 0xe7c98a, transparent: true, opacity: 0.65 });
      function latCirclePts(latDeg, rad) {
        var y = Math.sin(latDeg * D2R) * rad, r = Math.cos(latDeg * D2R) * rad, p = [];
        for (var i = 0; i <= 72; i++) {
          var a = i / 72 * Math.PI * 2;
          p.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
        }
        return p;
      }
      [-60, -30, 30, 60].forEach(function (la) {
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(latCirclePts(la, 1.004)), gridMat));
      });
      [23.5, -23.5, 66.5, -66.5].forEach(function (la) {
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(latCirclePts(la, 1.006)),
          new THREE.LineBasicMaterial({ color: 0xe7c98a, transparent: true, opacity: 0.48 })));
      });
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(latCirclePts(0, 1.006)), eqMat));
      [0, 45, 90, 135].forEach(function (lon) {
        var p = [];
        for (var i = 0; i <= 72; i++) {
          var la = -Math.PI / 2 + i / 72 * Math.PI;
          var L = lon * D2R;
          p.push(new THREE.Vector3(Math.cos(la) * Math.cos(L) * 1.004, Math.sin(la) * 1.004, Math.cos(la) * Math.sin(L) * 1.004));
        }
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), gridMat));
      });

      // 地轴
      var axisMat = new THREE.LineBasicMaterial({ color: 0xf0e2c2, transparent: true, opacity: 0.75 });
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -1.2, 0), new THREE.Vector3(0, 1.2, 0)
      ]), axisMat));

      // 当前纬度环
      var ringGeo = new THREE.BufferGeometry();
      var ringPts = [];
      for (var ri = 0; ri <= 72; ri++) {
        var ra = ri / 72 * Math.PI * 2;
        ringPts.push(new THREE.Vector3(Math.cos(ra), 0, Math.sin(ra)));
      }
      ringGeo.setFromPoints(ringPts);
      var latRing = new THREE.LineLoop(ringGeo, new THREE.LineBasicMaterial({ color: 0xffa37c, transparent: true, opacity: 0.85 }));
      scene.add(latRing);

      // 观测点（经度 0，随纬度移动）
      var obs = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xff6b4a }));
      scene.add(obs);
      var obsPin = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.16, 0)
      ]), new THREE.LineBasicMaterial({ color: 0xff8a62 }));
      scene.add(obsPin);

      // 太阳与平行光线
      var sunGroup = new THREE.Group();
      var sunBall = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 16),
        new THREE.MeshBasicMaterial({ color: 0xffd15c }));
      sunBall.position.set(1.95, 0, 0);
      sunGroup.add(sunBall);
      var rayMat = new THREE.LineBasicMaterial({ color: 0xe8c76b, transparent: true, opacity: 0.55 });
      [[0, 0], [0.34, 0.18], [-0.34, 0.18], [0.34, -0.18], [-0.34, -0.18]].forEach(function (o) {
        var g = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(1.76, o[0], o[1]), new THREE.Vector3(1.06, o[0], o[1])
        ]);
        sunGroup.add(new THREE.Line(g, rayMat));
      });
      scene.add(sunGroup);

      // 太阳直射点
      var sub = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xffe08a }));
      scene.add(sub);

      // 晨昏线
      var termGeo = new THREE.BufferGeometry();
      var termPts = [];
      for (var ti = 0; ti <= 96; ti++) {
        var ta = ti / 96 * Math.PI * 2;
        termPts.push(new THREE.Vector3(Math.cos(ta), Math.sin(ta), 0));
      }
      termGeo.setFromPoints(termPts);
      var termMat = new THREE.LineBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.9 });
      var terminator = new THREE.LineLoop(termGeo, termMat);
      scene.add(terminator);

      // 3D 文字标签（HTML 叠加层，随相机投影定位）
      var labelLayer = document.createElement('div');
      labelLayer.className = 'viz-3d-labels';
      var labelEls = {};
      [
        ['sun', '太阳', 'lb-sun'],
        ['obs', '观测点', 'lb-obs'],
        ['sub', '太阳直射点', 'lb-sub'],
        ['term', '晨昏线', 'lb-term'],
        ['axis', '地轴 · 北极', 'lb-axis'],
        ['eq', '赤道', 'lb-eq']
      ].forEach(function (def) {
        var el = document.createElement('span');
        el.className = 'viz-3d-label ' + def[2];
        el.textContent = def[1];
        labelLayer.appendChild(el);
        labelEls[def[0]] = el;
      });
      box3d.appendChild(labelLayer);

      var orbit = { theta: 0.36, phi: 1.18, r: 3.9 };
      function placeCamera() {
        var narrow = camera.aspect < 1.8;
        var rr = orbit.r * (narrow ? 1.28 : 1);
        var th = orbit.theta + (narrow ? 0.18 : 0);
        camera.position.set(
          rr * Math.sin(orbit.phi) * Math.sin(th),
          rr * Math.cos(orbit.phi),
          rr * Math.sin(orbit.phi) * Math.cos(th)
        );
        camera.lookAt(0, 0, 0);
      }
      placeCamera();

      var rendererState = {
        scene: scene, camera: camera, renderer: renderer,
        sunMat: sphereMat, sunDir: sunDir, latRing: latRing, obs: obs, obsPin: obsPin,
        sunGroup: sunGroup, sub: sub, terminator: terminator, orbit: orbit,
        placeCamera: placeCamera, el: renderer.domElement, labels: labelEls
      };

      // 拖动旋转 + 滚轮缩放
      var dragging = false, lastX = 0, lastY = 0;
      renderer.domElement.addEventListener('pointerdown', function (e) {
        dragging = true;
        lastX = e.clientX; lastY = e.clientY;
        try { renderer.domElement.setPointerCapture(e.pointerId); } catch (err) {}
        renderer.domElement.style.cursor = 'grabbing';
      });
      renderer.domElement.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var dx = e.clientX - lastX, dy = e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        orbit.theta -= dx * 0.008;
        orbit.phi = clamp(orbit.phi - dy * 0.008, 0.35, 2.45);
        placeCamera();
        render3d();
      });
      function endDrag() {
        dragging = false;
        renderer.domElement.style.cursor = 'grab';
      }
      renderer.domElement.addEventListener('pointerup', endDrag);
      renderer.domElement.addEventListener('pointercancel', endDrag);
      renderer.domElement.addEventListener('wheel', function (e) {
        e.preventDefault();
        orbit.r = clamp(orbit.r + e.deltaY * 0.0012, 2.4, 6.2);
        placeCamera();
        render3d();
      }, { passive: false });

      rendererState.resize = function () {
        var w = box3d.clientWidth || stage.clientWidth, h = box3d.clientHeight || stage.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        placeCamera();
        render3d();
      };
      rendererState.reset = function () {
        orbit.theta = 0.36; orbit.phi = 1.18; orbit.r = 3.9;
        placeCamera();
        render3d();
      };
      state.three = rendererState;
      return rendererState;
    }

    function updateLabels3d(s) {
      var W = s.el.clientWidth, H = s.el.clientHeight;
      if (!W || !H) return;
      var cam = s.camera;
      var tmp = new THREE.Vector3();
      function project(v) {
        tmp.copy(v).project(cam);
        return { x: (tmp.x * 0.5 + 0.5) * W, y: (-tmp.y * 0.5 + 0.5) * H, z: tmp.z };
      }
      function onSphere(v) {
        var dir = new THREE.Vector3().subVectors(cam.position, v);
        return v.clone().normalize().dot(dir) > 0.02;
      }
      function put(key, v, dx, dy, force) {
        var el = s.labels[key];
        if (!el) return;
        var p = project(v);
        var inside = p.z < 1 && p.x > 4 && p.x < W - 4 && p.y > 2 && p.y < H - 2;
        var ok = inside && (force || true);
        if (!inside || (!force && !onSphere(v))) { el.style.opacity = '0'; return; }
        el.style.opacity = '1';
        el.style.left = Math.round(p.x + dx) + 'px';
        el.style.top = Math.round(p.y + dy) + 'px';
      }
      var S = s.sunDir;
      put('sun', S.clone().multiplyScalar(1.95), 0, -24, true);
      put('obs', s.obs.position.clone(), 16, -12, false);
      put('sub', s.sub.position.clone(), 0, 20, false);
      // 晨昏线：挑一个朝向镜头的环上点
      var termPt = null;
      [[0, 1], [0.7, 0.7], [1, 0], [-0.7, 0.7]].some(function (a) {
        var p = new THREE.Vector3(a[0], a[1], 0).applyQuaternion(s.terminator.quaternion).multiplyScalar(1.01);
        if (onSphere(p)) { termPt = p; return true; }
        return false;
      });
      if (!termPt) termPt = new THREE.Vector3(0, 1, 0).applyQuaternion(s.terminator.quaternion).multiplyScalar(1.01);
      put('term', termPt, 0, -18, false);
      // 地轴 / 北极
      put('axis', new THREE.Vector3(0, 0.98, 0), 0, -20, true);
      // 赤道：取朝向镜头方向一侧的地球赤道表面点
      var eqDir = new THREE.Vector3(cam.position.x, 0, cam.position.z).normalize();
      var eqSide = new THREE.Vector3(-cam.position.z, 0, cam.position.x).normalize();
      var eqPt = eqDir.clone().multiplyScalar(0.45).add(eqSide.clone().multiplyScalar(0.89)).normalize().multiplyScalar(1.01);
      if (!onSphere(eqPt)) eqPt = eqDir.clone().multiplyScalar(0.45).sub(eqSide.clone().multiplyScalar(0.89)).normalize().multiplyScalar(1.01);
      put('eq', eqPt, 0, 16, false);
    }

    function render3d() {
      var s = state.three;
      if (!s) return;
      var phi = state.lat * D2R, delta = state.dec * D2R;
      var H = (state.time - 12) * 15 * D2R;
      var S = new THREE.Vector3(
        Math.cos(delta) * Math.cos(H),
        Math.sin(delta),
        Math.cos(delta) * Math.sin(H)
      ).normalize();
      s.sunDir.copy(S);
      s.sunMat.uniforms.sunDir.value.copy(S);
      s.obs.position.set(Math.cos(phi) * 1.018, Math.sin(phi) * 1.018, 0);
      s.obsPin.position.copy(s.obs.position);
      s.obsPin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(Math.cos(phi), Math.sin(phi), 0));
      s.obsPin.scale.setScalar(1);
      s.latRing.scale.set(Math.cos(phi), 1, Math.cos(phi));
      s.latRing.position.y = Math.sin(phi) * 1.008;
      s.sunGroup.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), S);
      s.sub.position.copy(S).multiplyScalar(1.02);
      s.terminator.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), S);
      s.renderer.render(s.scene, s.camera);
      updateLabels3d(s);
    }

    function renderAll() {
      updateOutputs();
      if (state.view === '2d') draw2d();
      if (state.three) render3d();
    }

    function setView(view) {
      state.view = view;
      [].forEach.call(figEl.querySelectorAll('[data-view]'), function (b) {
        var on = b.getAttribute('data-view') === view;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      var is3d = view === '3d';
      canvas.style.display = is3d ? 'none' : 'block';
      box3d.hidden = !is3d;
      resetBtn.hidden = !is3d;
      tip3d.hidden = !is3d;
      stage.classList.toggle('mode-3d', is3d);
      if (!is3d) { renderAll(); return; }
      errorBox.hidden = true;
      errorBox.textContent = '';
      if (state.three) { state.three.resize(); renderAll(); return; }
      loading.hidden = false;
      loadThree().then(function () {
        try {
          build3d();
          loading.hidden = true;
          renderAll();
        } catch (e) {
          loading.hidden = true;
          errorBox.hidden = false;
          errorBox.textContent = '3D 视图初始化失败，已保留 2D 曲线。';
          state.view = '2d';
          setView('2d');
        }
      }).catch(function () {
        loading.hidden = true;
        errorBox.hidden = false;
        errorBox.textContent = '3D 组件加载失败，请检查网络或继续使用 2D 曲线。';
        state.view = '2d';
        setView('2d');
      });
    }

    // 事件
    function bindRange(el) {
      el.addEventListener('input', function () {
        var k = el.getAttribute('data-k');
        state[k] = parseFloat(el.value);
        if (k === 'dec') {
          [].forEach.call(figEl.querySelectorAll('[data-season]'), function (b) {
            b.classList.toggle('on', Math.abs(parseFloat(b.getAttribute('data-season')) - state.dec) < 0.01);
          });
        }
        renderAll();
      });
    }
    Object.keys(inputs).forEach(function (k) { bindRange(inputs[k]); });
    [].forEach.call(figEl.querySelectorAll('[data-season]'), function (b) {
      b.addEventListener('click', function () {
        var v = parseFloat(b.getAttribute('data-season'));
        state.dec = v;
        inputs.dec.value = v;
        [].forEach.call(figEl.querySelectorAll('[data-season]'), function (x) {
          x.classList.toggle('on', x === b);
        });
        renderAll();
      });
    });
    [].forEach.call(figEl.querySelectorAll('[data-view]'), function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
    });
    resetBtn.addEventListener('click', function () {
      if (state.three && state.three.reset) state.three.reset();
    });

    var raf = null, lastT = 0;
    function tick(ts) {
      if (!state.playing) return;
      if (!lastT) lastT = ts;
      var dt = Math.min(80, ts - lastT) / 1000;
      lastT = ts;
      state.time = (state.time + dt * 3) % 24;
      inputs.time.value = state.time;
      renderAll();
      raf = requestAnimationFrame(tick);
    }
    playBtn.addEventListener('click', function () {
      state.playing = !state.playing;
      playBtn.textContent = state.playing ? '❚❚ 暂停' : '▶ 播放一天';
      if (state.playing) {
        lastT = 0;
        raf = requestAnimationFrame(tick);
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = null;
      }
    });

    // 尺寸与主题变化
    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () {
        if (state.view === '2d') draw2d();
        if (state.three) state.three.resize();
      });
      ro.observe(stage);
    } else {
      window.addEventListener('resize', function () {
        if (state.view === '2d') draw2d();
        if (state.three) state.three.resize();
      });
    }
    if (window.MutationObserver) {
      new MutationObserver(function () {
        if (state.view === '2d') draw2d();
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    renderAll();
  }

  function start() {
    [].forEach.call(document.querySelectorAll('[data-viz="solar"]'), build);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
