/* 地理交互图示：太阳高度与昼夜长短（2D 真实地球底图 + 高度曲线，3D 纹理地球）。
   - 2D 与 3D 共用纬度、直射点、地方时参数
   - “走一年”演示直射点在南北回归线之间往返，并在地图和地球上留下轨迹
   没有脚本 / 图片 / WebGL 时保留页面里的静态 SVG 回退。 */
(function () {
  'use strict';
  if (window.__geoViz) return;
  window.__geoViz = true;

  var THREE_URL = 'assets/three.min.js';
  var MAP_URL = 'assets/geo/earth-map.jpg';
  var MAP_SRC = window.__EARTH_MAP_DATA || MAP_URL;
  var YEAR_DAYS = 365.25;
  var MAX_TRAIL = 500;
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

  // 与 3D 坐标一致：经度向东为正，lon = (12 - 地方时) * 15°
  function sunLon(time, lon) {
    var l = (lon || 0) + (12 - time) * 15;
    return ((l + 180) % 360 + 360) % 360 - 180;
  }
  function sunDirFor(dec, lonDeg) {
    var delta = dec * D2R, lam = lonDeg * D2R;
    return [Math.cos(delta) * Math.cos(lam), Math.sin(delta), Math.cos(delta) * Math.sin(lam)];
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
  function fmtLon(v) {
    if (Math.abs(v) < 0.5) return '0°';
    return Math.round(Math.abs(v)) + '°' + (v > 0 ? 'E' : 'W');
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
  function phaseLabel(doy) {
    var d = doy % YEAR_DAYS;
    if (d < 91.3) return '春分→夏至';
    if (d < 182.6) return '夏至→秋分';
    if (d < 273.9) return '秋分→冬至';
    return '冬至→春分';
  }

  function build(fig) {
    if (fig.dataset.ready) return;
    fig.dataset.ready = '1';

    var state = {
      lat: 40, lon: 116, dec: 23.5, time: 12,
      view: '2d', anim: null,
      doy: null, yearDone: false, trail: [],
      three: null
    };
    var trailLon = function () { return sunLon(state.time, state.lon); };

    fig.classList.add('is-enhanced');
    fig.innerHTML =
      '<div class="viz-head"><span class="viz-tag">交互演示</span><h4>太阳高度与昼夜长短</h4>' +
      '<span class="viz-sub">拖动参数，2D 地图 / 曲线和 3D 地球一起变化；改经度会移动观测点</span></div>' +
      '<div class="viz-controls">' +
        '<label class="viz-field"><span class="vf-label">观测点纬度 <output data-out="lat"></output></span>' +
          '<input type="range" data-k="lat" min="-80" max="80" step="1" value="40" aria-label="观测点纬度"></label>' +
        '<label class="viz-field"><span class="vf-label">观测点经度 <output data-out="lon"></output></span>' +
          '<input type="range" data-k="lon" min="-180" max="180" step="1" value="116" aria-label="观测点经度"></label>' +
        '<label class="viz-field"><span class="vf-label">太阳直射点 <output data-out="dec"></output></span>' +
          '<input type="range" data-k="dec" min="-23.5" max="23.5" step="0.5" value="23.5" aria-label="太阳直射点纬度"></label>' +
        '<div class="viz-season"><span class="vf-label">节气</span><div>' +
          '<button type="button" data-season="0">春分/秋分</button>' +
          '<button type="button" data-season="23.5" class="on">夏至</button>' +
          '<button type="button" data-season="-23.5">冬至</button></div></div>' +
        '<label class="viz-field"><span class="vf-label">地方时 <output data-out="time"></output></span>' +
          '<input type="range" data-k="time" min="0" max="24" step="0.25" value="12" aria-label="地方时"></label>' +
        '<div class="viz-actions">' +
          '<button type="button" class="viz-play" data-act="play-day">▶ 播放一天</button>' +
          '<button type="button" class="viz-play" data-act="play-year">▶ 走一年</button>' +
        '</div>' +
      '</div>' +
      '<div class="viz-toolbar">' +
        '<div class="viz-tabs" role="tablist" aria-label="视图切换">' +
          '<button type="button" class="on" data-view="2d" role="tab" aria-selected="true">2D 地图与曲线</button>' +
          '<button type="button" data-view="3d" role="tab" aria-selected="false">3D 地球</button>' +
        '</div>' +
        '<span class="viz-date" data-out="date"></span>' +
        '<button type="button" class="viz-reset" data-act="reset" hidden>重置视角</button>' +
        '<span class="viz-tip3d" hidden>拖动旋转 · 滚轮缩放</span>' +
      '</div>' +
      '<div class="viz-stage">' +
        '<canvas class="viz-canvas2d" aria-label="太阳光照地图与太阳高度随地方时变化曲线"></canvas>' +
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
      '<figcaption>同一组参数同时驱动 2D 世界地图、太阳高度曲线和 3D 地球。正午太阳高度 <b>H = 90° − |当地纬度 − 直射点纬度|</b>；' +
      '太阳高度低于 0° 表示太阳在地平线下。2D 地图用真实地球纹理做底图，虚线标出南北回归线和观测点纬线；' +
      '3D 视图里黄色球是太阳，红点是观测点，亮色环是晨昏线。点“走一年”看直射点在南北回归线之间往返并留下轨迹；' +
      '拖动“观测点经度”会移动地图和 3D 地球上的观测点，曲线用的是当地地方时，所以高度曲线不变。' +
      '<span class="viz-credit">地球纹理：NASA Blue Marble（公有领域），已压缩处理。</span></figcaption>';

    var figEl = fig;
    var stage = figEl.querySelector('.viz-stage');
    var canvas = figEl.querySelector('.viz-canvas2d');
    var ctx = canvas.getContext('2d');
    var box3d = figEl.querySelector('.viz-3d');
    var loading = figEl.querySelector('.viz-loading');
    var errorBox = figEl.querySelector('.viz-error');
    var resetBtn = figEl.querySelector('.viz-reset');
    var tip3d = figEl.querySelector('.viz-tip3d');
    var dayBtn = figEl.querySelector('[data-act="play-day"]');
    var yearBtn = figEl.querySelector('[data-act="play-year"]');
    var inputs = {};
    [].forEach.call(figEl.querySelectorAll('input[data-k]'), function (el) { inputs[el.getAttribute('data-k')] = el; });
    var outs = {};
    [].forEach.call(figEl.querySelectorAll('[data-out]'), function (el) { outs[el.getAttribute('data-out')] = el; });

    // 地球纹理：2D 地图底图和 3D 球体共用同一张本地图
    var earthImg = new Image();
    var mapReady = false;
    earthImg.onload = function () {
      mapReady = true;
      if (state.view === '2d') draw2d();
    };
    earthImg.src = MAP_SRC;

    var shadeCv = document.createElement('canvas');
    shadeCv.width = 120; shadeCv.height = 60;
    var shadeCtx = shadeCv.getContext('2d');
    var shadeImg = shadeCtx.createImageData(120, 60);

    function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

    function updateOutputs() {
      var info = dayInfo(state.lat, state.dec);
      var noon = 90 - Math.abs(state.lat - state.dec);
      var alt = solarAltitude(state.lat, state.dec, state.time);
      outs.lat.textContent = fmtLat(state.lat);
      outs.lon.textContent = fmtLon(state.lon);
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
      if (state.doy == null) outs.date.textContent = '';
      else if (state.yearDone) outs.date.textContent = '一年走完 · 回到春分';
      else outs.date.textContent = '第 ' + Math.round(state.doy) + ' 天 · ' + phaseLabel(state.doy);
      [].forEach.call(figEl.querySelectorAll('[data-season]'), function (b) {
        b.classList.toggle('on', Math.abs(parseFloat(b.getAttribute('data-season')) - state.dec) < 0.35);
      });
    }

    function updateButtons() {
      dayBtn.textContent = state.anim === 'day' ? '❚❚ 暂停' : '▶ 播放一天';
      if (state.anim === 'year') yearBtn.textContent = '❚❚ 暂停一年';
      else if (state.yearDone) yearBtn.textContent = '↻ 再走一年';
      else if (state.doy != null && state.doy > 0) yearBtn.textContent = '▶ 继续走一年';
      else yearBtn.textContent = '▶ 走一年';
    }

    // ---------- 2D：真实地球底图 + 太阳高度曲线 ----------
    function latYFor(lat, mapY, mapH) { return mapY + (90 - lat) / 180 * mapH; }
    function lonXFor(lon, mapX, mapW) { return mapX + (lon + 180) / 360 * mapW; }

    function drawMap(L, C) {
      var mapX = L.mapX, mapY = L.mapY, mapW = L.mapW, mapH = L.mapH;
      function latY(lat) { return latYFor(lat, mapY, mapH); }
      function lonX(lon) { return lonXFor(lon, mapX, mapW); }
      ctx.save();
      ctx.beginPath();
      ctx.rect(mapX, mapY, mapW, mapH);
      ctx.clip();

      if (mapReady) {
        ctx.drawImage(earthImg, mapX, mapY, mapW, mapH);
        ctx.fillStyle = 'rgba(255,255,255,.05)';
        ctx.fillRect(mapX, mapY, mapW, mapH);
      } else {
        ctx.fillStyle = '#dce9f1';
        ctx.fillRect(mapX, mapY, mapW, mapH);
      }

      // 昼夜阴影（低分辨率离屏计算后拉伸）
      var SW = shadeCv.width, SH = shadeCv.height, data = shadeImg.data;
      var delta = state.dec * D2R;
      var lonSun = sunLon(state.time, state.lon);
      var idx = 0;
      for (var j = 0; j < SH; j++) {
        var lat = 90 - (j + 0.5) / SH * 180;
        var phi = lat * D2R, sphi = Math.sin(phi), cphi = Math.cos(phi);
        for (var i = 0; i < SW; i++) {
          var lon = -180 + (i + 0.5) / SW * 360;
          var Hh = (lon - lonSun) * D2R;
          var sa = sphi * Math.sin(delta) + cphi * Math.cos(delta) * Math.cos(Hh);
          var alt = Math.asin(clamp(sa, -1, 1)) * R2D;
          var night = clamp((-alt + 4) / 20, 0, 1);
          data[idx++] = 6;
          data[idx++] = 11;
          data[idx++] = 22;
          data[idx++] = Math.round(night * 0.56 * 255);
        }
      }
      shadeCtx.putImageData(shadeImg, 0, 0);
      ctx.drawImage(shadeCv, mapX, mapY, mapW, mapH);

      // 纬线
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,235,190,.55)';
      ctx.beginPath();
      ctx.moveTo(mapX, latY(0));
      ctx.lineTo(mapX + mapW, latY(0));
      ctx.stroke();

      [23.5, -23.5].forEach(function (la) {
        ctx.strokeStyle = 'rgba(255,214,120,.96)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(mapX, latY(la));
        ctx.lineTo(mapX + mapW, latY(la));
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // 观测点所在纬线 / 经线
      ctx.strokeStyle = 'rgba(255,138,98,.92)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(mapX, latY(state.lat));
      ctx.lineTo(mapX + mapW, latY(state.lat));
      ctx.moveTo(lonX(state.lon), mapY);
      ctx.lineTo(lonX(state.lon), mapY + mapH);
      ctx.stroke();
      ctx.setLineDash([]);

      // 直射点年度轨迹
      if (state.trail.length > 1) {
        ctx.strokeStyle = 'rgba(255,214,120,.95)';
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        var started = false;
        for (var k = 0; k < state.trail.length; k++) {
          var p = state.trail[k];
          var tx = lonX(p.lon), ty = latY(p.dec);
          if (!started) { ctx.moveTo(tx, ty); started = true; } else ctx.lineTo(tx, ty);
        }
        ctx.stroke();
        var step = Math.max(1, Math.floor(state.trail.length / 28));
        for (var d = 0; d < state.trail.length; d += step) {
          var pp = state.trail[d];
          ctx.fillStyle = 'rgba(255,232,166,.95)';
          ctx.beginPath();
          ctx.arc(lonX(pp.lon), latY(pp.dec), 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 观测点与直射点
      function dot(x, y, r, fill, ring) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        if (ring) {
          ctx.strokeStyle = ring;
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
      }
      dot(lonX(state.lon), latY(state.lat), 3.4, '#ff6b4a', 'rgba(255,255,255,.9)');
      var sx = lonX(lonSun), sy = latY(state.dec);
      dot(sx, sy, 4.4, '#ffd15c', 'rgba(255,255,255,.9)');

      // 地图文字
      function mapText(text, x, y, color, align) {
        var fs = mapW < 330 ? 10 : 11;
        ctx.font = '600 ' + fs + 'px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.textAlign = align || 'left';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = 'rgba(8,14,22,.82)';
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
      }
      // 文字直接写在对应的纬线上，不再加底框遮挡地图
      mapText('北回归线 23.5°N', mapX + 6, latY(23.5), '#ffe4a6');
      mapText('南回归线 23.5°S', mapX + 6, latY(-23.5), '#ffe4a6');
      mapText('观测点', mapX + mapW - 6,
        clamp(latY(state.lat), mapY + 10, mapY + mapH - 10), '#ffd9cc', 'right');
      mapText('直射点', clamp(sx + 8, mapX + 4, mapX + mapW - 44),
        clamp(sy - 10, mapY + 10, mapY + mapH - 10), '#fff0b8', 'left');

      ctx.restore();
      ctx.strokeStyle = 'rgba(140,130,112,.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(mapX + 0.5, mapY + 0.5, mapW - 1, mapH - 1);
    }

    function drawChart(L, C) {
      var x0 = L.chartX, y0 = L.chartY, w = L.chartW, h = L.chartH;
      var padL = 40, padR = 10, padT = 26, padB = 24;
      var px0 = x0 + padL, py0 = y0 + padT;
      var pw = Math.max(10, w - padL - padR), ph = Math.max(10, h - padT - padB);
      function X(t) { return px0 + t / 24 * pw; }
      function Y(a) { return py0 + (90 - a) / 180 * ph; }

      ctx.fillStyle = C.day;
      ctx.fillRect(px0, py0, pw, Y(0) - py0);
      ctx.fillStyle = C.night;
      ctx.fillRect(px0, Y(0), pw, py0 + ph - Y(0));

      ctx.save();
      ctx.font = '10.5px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = C.text;
      ctx.fillText('白昼', px0 + 6, py0 + 5);
      ctx.fillStyle = C.dim;
      ctx.fillText('黑夜', px0 + 6, Y(0) + 6);
      ctx.restore();

      ctx.lineWidth = 1;
      ctx.font = '10px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      [-90, -60, -30, 0, 30, 60, 90].forEach(function (a) {
        ctx.strokeStyle = a === 0 ? C.dim : C.grid;
        ctx.setLineDash(a === 0 ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(px0, Y(a));
        ctx.lineTo(px0 + pw, Y(a));
        ctx.stroke();
        ctx.fillStyle = a === 0 ? C.text : C.dim;
        ctx.fillText(a + '°', px0 - 6, Y(a));
      });
      ctx.setLineDash([]);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [0, 6, 12, 18, 24].forEach(function (t) {
        ctx.strokeStyle = C.grid;
        ctx.beginPath();
        ctx.moveTo(X(t), py0);
        ctx.lineTo(X(t), py0 + ph);
        ctx.stroke();
        ctx.fillStyle = C.dim;
        ctx.fillText(t + ':00', X(t), py0 + ph + 6);
      });

      // 太阳高度曲线
      ctx.beginPath();
      var first = true;
      for (var t = 0; t <= 24; t += 0.1) {
        var px = X(t), py = Y(solarAltitude(state.lat, state.dec, t));
        if (first) { ctx.moveTo(px, py); first = false; } else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // 当前时刻
      var alt = solarAltitude(state.lat, state.dec, state.time);
      var cx = X(state.time), cy = Y(alt);
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, py0);
      ctx.lineTo(cx, py0 + ph);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = C.sun;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = C.bg;
      ctx.lineWidth = 2;
      ctx.stroke();

      // 日出 / 日落位置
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

      // 标题
      ctx.fillStyle = C.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '11px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.fillText('太阳高度角（°）', x0 + 2, y0 + 5);
      ctx.textAlign = 'right';
      ctx.fillStyle = C.dim;
      ctx.font = '10px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.fillText('横轴：地方时', x0 + w - 2, y0 + 6);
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
        bg: '#1c1b18', grid: 'rgba(255,255,255,.09)', text: '#c8c0b2', dim: '#8c8578',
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

      var side = cssW >= 620;
      var L = {};
      if (side) {
        L.mapW = Math.min(390, Math.round(cssW * 0.50));
        L.mapH = Math.round(L.mapW / 2);
        L.mapX = 12;
        L.mapY = Math.round((cssH - L.mapH) / 2);
        L.chartX = L.mapX + L.mapW + 16;
        L.chartY = 10;
        L.chartW = cssW - L.chartX - 12;
        L.chartH = cssH - 20;
      } else {
        L.mapW = cssW - 24;
        L.mapH = Math.round(L.mapW / 2);
        L.mapX = 12;
        L.mapY = 8;
        L.chartX = 12;
        L.chartY = L.mapY + L.mapH + 14;
        L.chartW = L.mapW;
        L.chartH = cssH - L.chartY - 10;
      }
      drawMap(L, C);
      drawChart(L, C);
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

      var sphereGeo = new THREE.SphereGeometry(1, 64, 48);
      var sphereMat = new THREE.ShaderMaterial({
        uniforms: {
          sunDir: { value: new THREE.Vector3(1, 0, 0) },
          earthMap: { value: null },
          useMap: { value: 0 }
        },
        vertexShader: 'varying vec3 vN; varying vec2 vUv; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 sunDir; uniform sampler2D earthMap; uniform float useMap; varying vec3 vN; varying vec2 vUv; void main(){ float d = dot(normalize(vN), normalize(sunDir)); float k = smoothstep(-0.10, 0.12, d); vec3 base = useMap > 0.5 ? texture2D(earthMap, vUv).rgb : vec3(0.26, 0.50, 0.68); vec3 night = base * 0.10 + vec3(0.008, 0.012, 0.022); vec3 day = base * 1.02; gl_FragColor = vec4(mix(night, day, k), 1.0); }'
      });
      var earth = new THREE.Mesh(sphereGeo, sphereMat);
      scene.add(earth);

      // 真实地球贴图（异步加载，失败就用纯色海洋）
      try {
        var loader = new THREE.TextureLoader();
        loader.load(MAP_SRC, function (tex) {
          tex.wrapS = THREE.RepeatWrapping;
          sphereMat.uniforms.earthMap.value = tex;
          sphereMat.uniforms.useMap.value = 1;
          if (state.three) render3d();
        }, undefined, function () { /* 保持纯色球体 */ });
      } catch (e) { /* ignore */ }

      // 经纬网
      var gridMat = new THREE.LineBasicMaterial({ color: 0xcfe2f2, transparent: true, opacity: 0.24 });
      var eqMat = new THREE.LineBasicMaterial({ color: 0xe7c98a, transparent: true, opacity: 0.62 });
      var tropicMat = new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.88 });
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
      [23.5, -23.5].forEach(function (la) {
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(latCirclePts(la, 1.006)), tropicMat));
      });
      [66.5, -66.5].forEach(function (la) {
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(latCirclePts(la, 1.005)),
          new THREE.LineBasicMaterial({ color: 0x9ec4e4, transparent: true, opacity: 0.34 })));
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

      // 观测点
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

      // 年度轨迹线：太阳本身 + 直射点
      function makeTrail(color, opacity) {
        var geo = new THREE.BufferGeometry();
        var arr = new Float32Array(MAX_TRAIL * 3);
        geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        geo.setDrawRange(0, 0);
        var line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: opacity }));
        line.frustumCulled = false;
        scene.add(line);
        return line;
      }
      var sunTrail = makeTrail(0xffd27a, 0.8);
      var subTrail = makeTrail(0xfff0c2, 0.9);

      // 3D 文字标签
      var labelLayer = document.createElement('div');
      labelLayer.className = 'viz-3d-labels';
      var labelEls = {};
      [
        ['sun', '太阳', 'lb-sun'],
        ['obs', '观测点', 'lb-obs'],
        ['sub', '太阳直射点', 'lb-sub'],
        ['term', '晨昏线', 'lb-term'],
        ['axis', '地轴 · 北极', 'lb-axis'],
        ['eq', '赤道', 'lb-eq'],
        ['tropicN', '北回归线', 'lb-tropic'],
        ['tropicS', '南回归线', 'lb-tropic']
      ].forEach(function (def) {
        var el = document.createElement('span');
        el.className = 'viz-3d-label ' + def[2];
        el.textContent = def[1];
        labelLayer.appendChild(el);
        labelEls[def[0]] = el;
      });
      box3d.appendChild(labelLayer);

      var orbit = { theta: (116 - state.lon) * D2R, phi: 1.18, r: 3.9 };
      function placeCamera() {
        var narrow = camera.aspect < 1.8;
        var rr = orbit.r * (narrow ? 1.28 : 1);
        var th = orbit.theta + (narrow ? 0.22 : 0);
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
        earthMat: sphereMat, sunDir: new THREE.Vector3(1, 0, 0),
        latRing: latRing, obs: obs, obsPin: obsPin,
        sunGroup: sunGroup, sub: sub, terminator: terminator, orbit: orbit,
        sunTrail: sunTrail, subTrail: subTrail,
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
        orbit.theta = (116 - state.lon) * D2R; orbit.phi = 1.18; orbit.r = 3.9;
        placeCamera();
        render3d();
      };
      state.three = rendererState;
      return rendererState;
    }

    function updateTrail(line, radius) {
      var pos = line.geometry.attributes.position;
      var pts = state.trail;
      var n = pts.length;
      if (!n) { line.geometry.setDrawRange(0, 0); return; }
      var m = Math.min(n, MAX_TRAIL);
      for (var i = 0; i < m; i++) {
        var idx = m === n ? i : Math.floor(i * (n - 1) / (m - 1));
        var p = pts[idx];
        var d = sunDirFor(p.dec, p.lon);
        pos.setXYZ(i, d[0] * radius, d[1] * radius, d[2] * radius);
      }
      pos.needsUpdate = true;
      line.geometry.setDrawRange(0, m);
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
        if (p.z >= 1) { el.style.opacity = '0'; return; }
        var lx = p.x + dx, ly = p.y + dy;
        if (force) {
          lx = clamp(lx, 30, W - 30);
          ly = clamp(ly, 12, H - 12);
        } else if (p.x < 4 || p.x > W - 4 || p.y < 2 || p.y > H - 2 || !onSphere(v)) {
          el.style.opacity = '0';
          return;
        }
        el.style.opacity = '1';
        el.style.left = Math.round(lx) + 'px';
        el.style.top = Math.round(ly) + 'px';
      }
      var S = s.sunDir;
      put('sun', S.clone().multiplyScalar(1.95), 0, -16, true);
      put('obs', s.obs.position.clone(), 14, -11, false);
      put('sub', s.sub.position.clone(), 0, 16, false);
      // 晨昏线
      var termPt = null;
      [[0, 1], [0.7, 0.7], [1, 0], [-0.7, 0.7]].some(function (a) {
        var p = new THREE.Vector3(a[0], a[1], 0).applyQuaternion(s.terminator.quaternion).multiplyScalar(1.01);
        if (onSphere(p)) { termPt = p; return true; }
        return false;
      });
      if (!termPt) termPt = new THREE.Vector3(0, 1, 0).applyQuaternion(s.terminator.quaternion).multiplyScalar(1.01);
      put('term', termPt, 0, 0, false);
      put('axis', new THREE.Vector3(0, 1.10, 0), 0, -8, true);

      // 赤道与南北回归线：放在朝向镜头的可见一侧
      var camDir = new THREE.Vector3(cam.position.x, 0, cam.position.z).normalize();
      var side = new THREE.Vector3(-cam.position.z, 0, cam.position.x).normalize();
      function ringLabel(latDeg, dx, dy, sideSign) {
        var y = Math.sin(latDeg * D2R), r = Math.cos(latDeg * D2R);
        var sgn = sideSign || 1;
        var d2 = camDir.clone().multiplyScalar(0.70).add(side.clone().multiplyScalar(0.62 * sgn)).normalize();
        return new THREE.Vector3(d2.x * r * 1.012, y * 1.012, d2.z * r * 1.012);
      }
      put('eq', ringLabel(0, 0, 0, 1), 0, 0, false);
      put('tropicN', ringLabel(23.5, 0, 0, 1), 0, 0, false);
      put('tropicS', ringLabel(-23.5, 0, 0, 1), 0, 0, false);
    }

    function render3d() {
      var s = state.three;
      if (!s) return;
      var phi = state.lat * D2R;
      var dir = sunDirFor(state.dec, sunLon(state.time, state.lon));
      var S = new THREE.Vector3(dir[0], dir[1], dir[2]);
      s.sunDir.copy(S);
      s.earthMat.uniforms.sunDir.value.copy(S);
      var lam = state.lon * D2R;
      var ox = Math.cos(phi) * Math.cos(lam), oy = Math.sin(phi), oz = Math.cos(phi) * Math.sin(lam);
      s.obs.position.set(ox * 1.018, oy * 1.018, oz * 1.018);
      s.obsPin.position.copy(s.obs.position);
      s.obsPin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(ox, oy, oz));
      s.latRing.scale.set(Math.cos(phi), 1, Math.cos(phi));
      s.latRing.position.y = Math.sin(phi) * 1.008;
      s.sunGroup.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), S);
      s.sub.position.copy(S).multiplyScalar(1.02);
      s.terminator.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), S);
      updateTrail(s.sunTrail, 1.95);
      updateTrail(s.subTrail, 1.012);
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
          errorBox.textContent = '3D 视图初始化失败，已保留 2D 地图与曲线。';
          state.view = '2d';
          setView('2d');
        }
      }).catch(function () {
        loading.hidden = true;
        errorBox.hidden = false;
        errorBox.textContent = '3D 组件加载失败，请检查网络或继续使用 2D 地图与曲线。';
        state.view = '2d';
        setView('2d');
      });
    }

    // ---------- 动画与轨迹 ----------
    var raf = null, lastT = 0;

    function clearTrail() {
      state.trail = [];
      state.doy = null;
      state.yearDone = false;
    }

    function stopAnim() {
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      state.anim = null;
      lastT = 0;
      updateButtons();
    }

    function startAnim(mode) {
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      state.anim = mode;
      lastT = 0;
      updateButtons();
      raf = requestAnimationFrame(tick);
    }

    function tick(ts) {
      if (!state.anim) return;
      if (!lastT) lastT = ts;
      var dt = Math.min(80, ts - lastT) / 1000;
      lastT = ts;
      if (state.anim === 'day') {
        state.time = (state.time + dt * 3) % 24;
        inputs.time.value = state.time;
        renderAll();
        raf = requestAnimationFrame(tick);
        return;
      }
      // 一年：从春分出发，匀速走完 365.25 天
      if (state.doy == null) state.doy = 0;
      state.doy += dt * (YEAR_DAYS / 6);
      var done = false;
      if (state.doy >= YEAR_DAYS) {
        state.doy = YEAR_DAYS;
        done = true;
      }
      state.dec = 23.5 * Math.sin(2 * Math.PI * state.doy / YEAR_DAYS);
      inputs.dec.value = state.dec;
      var lon = trailLon();
      var last = state.trail[state.trail.length - 1];
      if (!last || Math.abs(last.dec - state.dec) > 0.01) {
        state.trail.push({ dec: state.dec, lon: lon });
      }
      if (done) {
        var last2 = state.trail[state.trail.length - 1];
        if (!last2 || Math.abs(last2.dec - state.dec) > 0.001 || Math.abs(last2.lon - lon) > 0.001) {
          state.trail.push({ dec: state.dec, lon: lon });
        }
        state.yearDone = true;
        stopAnim();
        renderAll();
        return;
      }
      renderAll();
      raf = requestAnimationFrame(tick);
    }

    // 事件
    Object.keys(inputs).forEach(function (k) {
      inputs[k].addEventListener('input', function () {
        var v = parseFloat(inputs[k].value);
        if (k === 'lat') {
          state.lat = v;
        } else if (k === 'lon') {
          stopAnim();
          if (state.trail.length || state.doy != null) clearTrail();
          state.lon = v;
          if (state.three) {
            state.three.orbit.theta = (116 - state.lon) * D2R;
            state.three.placeCamera();
          }
        } else if (k === 'dec') {
          stopAnim();
          clearTrail();
          state.dec = v;
        } else if (k === 'time') {
          stopAnim();
          if (state.trail.length) clearTrail();
          state.time = v;
        }
        renderAll();
      });
    });
    [].forEach.call(figEl.querySelectorAll('[data-season]'), function (b) {
      b.addEventListener('click', function () {
        stopAnim();
        clearTrail();
        var v = parseFloat(b.getAttribute('data-season'));
        state.dec = v;
        inputs.dec.value = v;
        renderAll();
      });
    });
    [].forEach.call(figEl.querySelectorAll('[data-view]'), function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
    });
    resetBtn.addEventListener('click', function () {
      if (state.three && state.three.reset) state.three.reset();
    });

    dayBtn.addEventListener('click', function () {
      if (state.anim === 'day') { stopAnim(); renderAll(); return; }
      stopAnim();
      if (state.trail.length || state.doy != null) clearTrail();
      startAnim('day');
    });

    yearBtn.addEventListener('click', function () {
      if (state.anim === 'year') { stopAnim(); renderAll(); return; }
      stopAnim();
      if (state.yearDone || state.doy == null) {
        state.trail = [];
        state.yearDone = false;
        state.doy = 0;
      }
      startAnim('year');
    });

    // 尺寸与主题
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () {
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

    updateButtons();
    renderAll();
  }

  function start() {
    [].forEach.call(document.querySelectorAll('[data-viz="solar"]'), build);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
