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
  var d3GeoPromise = null;
  function loadD3Geo() {
    if (window.d3 && window.d3.geoOrthographic) return Promise.resolve(window.d3);
    if (d3GeoPromise) return d3GeoPromise;
    function loadOne(src) {
      return new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = resolve;
        s.onerror = function () { reject(new Error(src + ' load failed')); };
        document.head.appendChild(s);
      });
    }
    d3GeoPromise = loadOne('assets/d3-array.min.js')
      .then(function () { return loadOne('assets/d3-geo.min.js'); })
      .then(function () {
        if (window.d3 && window.d3.geoOrthographic) return window.d3;
        throw new Error('d3-geo missing');
      });
    return d3GeoPromise;
  }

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
      '<div class="viz-head"><span class="viz-tag">交互演示</span><h4>太阳高度与昼夜长短</h4></div>' +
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
      '<figcaption>正午太阳高度 <b>H = 90° − |当地纬度 − 直射点纬度|</b>。<span class="viz-credit">地球纹理：NASA Blue Marble（公有领域）。</span></figcaption>';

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

  // ================= 等高线交互演示 =================
  var CX0 = -1.2, CX1 = 1.2, CZ0 = -0.6, CZ1 = 0.6;

  function contourHeight(x, z, preset) {
    if (preset === 'crater') {
      var r = Math.sqrt(x * x + z * z);
      var h = 300 + 760 * Math.exp(-(r - 0.52) * (r - 0.52) / 0.05) -
              260 * Math.exp(-(r * r) / 0.06);
      return Math.max(35, h);
    }
    var vx = 0.05 * Math.sin(z * 4);
    var h = 160
      + 820 * Math.exp(-((x + 0.46) * (x + 0.46) + (z + 0.12) * (z + 0.12)) / 0.17)
      + 700 * Math.exp(-((x - 0.50) * (x - 0.50) + (z - 0.14) * (z - 0.14)) / 0.15)
      - 260 * Math.exp(-((x - vx) * (x - vx)) / 0.025)
      + 60 * z;
    return Math.max(40, h);
  }

  function contourColor(t) {
    t = clamp(t, 0, 1);
    var stops = [
      [0.00, 150, 190, 150],
      [0.28, 190, 196, 142],
      [0.52, 208, 180, 124],
      [0.74, 172, 132, 92],
      [0.90, 208, 190, 165],
      [1.00, 244, 241, 234]
    ];
    for (var i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i];
        var k = (t - a[0]) / (b[0] - a[0]);
        return [Math.round(a[1] + (b[1] - a[1]) * k),
                Math.round(a[2] + (b[2] - a[2]) * k),
                Math.round(a[3] + (b[3] - a[3]) * k)];
      }
    }
    return [244, 241, 234];
  }

  function buildContour(fig) {
    if (fig.dataset.ready) return;
    fig.dataset.ready = '1';
    var state = { preset: 'valley', interval: 100, view: '2d', three: null };
    var cache = {};

    function rangeFor(preset) {
      var key = 'range_' + preset;
      if (cache[key]) return cache[key];
      var mn = 1e9, mx = -1e9, mxp = { x: 0, z: 0 }, mnp = { x: 0, z: 0 };
      var nx = 60, nz = 30;
      for (var j = 0; j <= nz; j++) {
        var z = CZ1 - j / nz * (CZ1 - CZ0);
        for (var i = 0; i <= nx; i++) {
          var x = CX0 + i / nx * (CX1 - CX0);
          var h = contourHeight(x, z, preset);
          if (h < mn) { mn = h; mnp = { x: x, z: z }; }
          if (h > mx) { mx = h; mxp = { x: x, z: z }; }
        }
      }
      return (cache[key] = { min: mn, max: mx, maxPt: mxp, minPt: mnp });
    }

    function levelsFor(preset, interval) {
      var rng = rangeFor(preset);
      var lv = [];
      var first = Math.ceil((rng.min + 0.001) / interval) * interval;
      for (var v = first; v < rng.max; v += interval) lv.push(v);
      return lv;
    }

    function getContours(preset, interval) {
      var key = 'cont_' + preset + '_' + interval;
      if (cache[key]) return cache[key];
      var nx = 72, nz = 36;
      var gw = nx + 1, gh = nz + 1;
      var hs = new Float32Array(gw * gh);
      var xs = [], zs = [];
      for (var i = 0; i < gw; i++) xs.push(CX0 + i / nx * (CX1 - CX0));
      for (var j = 0; j < gh; j++) zs.push(CZ1 - j / nz * (CZ1 - CZ0));
      for (var jj = 0; jj < gh; jj++) {
        for (var ii = 0; ii < gw; ii++) {
          hs[jj * gw + ii] = contourHeight(xs[ii], zs[jj], preset);
        }
      }
      var levels = levelsFor(preset, interval).map(function (val) {
        var segs = [];
        for (var j = 0; j < nz; j++) {
          for (var i = 0; i < nx; i++) {
            var a = hs[j * gw + i], b = hs[j * gw + i + 1];
            var c = hs[(j + 1) * gw + i + 1], d = hs[(j + 1) * gw + i];
            var pts = [];
            function edge(h1, h2, x1, z1, x2, z2) {
              if ((h1 < val) !== (h2 < val)) {
                var t = (val - h1) / (h2 - h1);
                pts.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
              }
            }
            edge(a, b, xs[i], zs[j], xs[i + 1], zs[j]);
            edge(b, c, xs[i + 1], zs[j], xs[i + 1], zs[j + 1]);
            edge(c, d, xs[i + 1], zs[j + 1], xs[i], zs[j + 1]);
            edge(d, a, xs[i], zs[j + 1], xs[i], zs[j]);
            if (pts.length === 2) {
              segs.push(pts[0][0], pts[0][1], pts[1][0], pts[1][1]);
            } else if (pts.length === 4) {
              segs.push(pts[0][0], pts[0][1], pts[1][0], pts[1][1]);
              segs.push(pts[2][0], pts[2][1], pts[3][0], pts[3][1]);
            }
          }
        }
        return { value: val, segs: segs };
      });
      return (cache[key] = levels);
    }

    function getShade(preset) {
      var key = 'shade_' + preset;
      if (cache[key]) return cache[key];
      var W = 240, H = 120;
      var cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      var c = cv.getContext('2d');
      var img = c.createImageData(W, H);
      var data = img.data, rng = rangeFor(preset);
      var s = 0.00065;
      var lx = -0.52, ly = 0.72, lz = 0.46;
      for (var j = 0; j < H; j++) {
        var z = CZ1 - (j + 0.5) / H * (CZ1 - CZ0);
        for (var i = 0; i < W; i++) {
          var x = CX0 + (i + 0.5) / W * (CX1 - CX0);
          var h = contourHeight(x, z, preset);
          var t = (h - rng.min) / (rng.max - rng.min);
          var col = contourColor(t);
          var e = 0.025;
          var dx = (contourHeight(x + e, z, preset) - contourHeight(x - e, z, preset)) / (2 * e);
          var dz = (contourHeight(x, z + e, preset) - contourHeight(x, z - e, preset)) / (2 * e);
          var nx0 = -dx * s, ny0 = 1, nz0 = -dz * s;
          var nl = Math.sqrt(nx0 * nx0 + ny0 * ny0 + nz0 * nz0);
          var dot = (nx0 * lx + ny0 * ly + nz0 * lz) / nl;
          var shade = clamp(0.58 + 0.52 * dot, 0.38, 1.12);
          // 陡崖/陡坡更暗
          var slope = Math.sqrt(dx * dx + dz * dz) * s;
          shade *= clamp(1 - slope * 0.28, 0.62, 1.05);
          var idx = (j * W + i) * 4;
          data[idx] = Math.round(clamp(col[0] * shade, 0, 255));
          data[idx + 1] = Math.round(clamp(col[1] * shade, 0, 255));
          data[idx + 2] = Math.round(clamp(col[2] * shade, 0, 255));
          data[idx + 3] = 255;
        }
      }
      c.putImageData(img, 0, 0);
      return (cache[key] = cv);
    }

    function fmtHeight(v) { return Math.round(v) + ' m'; }

    // ---------- DOM ----------
    fig.classList.add('is-enhanced');
    fig.innerHTML =
      '<div class="viz-head"><span class="viz-tag">交互演示</span><h4>等高线与地形判读</h4></div>' +
      '<div class="viz-controls">' +
        '<div class="viz-season"><span class="vf-label">地形</span><div>' +
          '<button type="button" data-preset="valley" class="on">双峰一谷</button>' +
          '<button type="button" data-preset="crater">火山口</button></div></div>' +
        '<label class="viz-field"><span class="vf-label">等高距 <output data-out="interval"></output></span>' +
          '<input type="range" data-k="interval" min="20" max="200" step="10" value="100" aria-label="等高距"></label>' +
      '</div>' +
      '<div class="viz-toolbar">' +
        '<div class="viz-tabs" role="tablist" aria-label="视图切换">' +
          '<button type="button" class="on" data-view="2d" role="tab" aria-selected="true">2D 等高线图</button>' +
          '<button type="button" data-view="3d" role="tab" aria-selected="false">3D 地形</button>' +
        '</div>' +
        '<button type="button" class="viz-reset" data-act="reset" hidden>重置视角</button>' +
        '<span class="viz-tip3d" hidden>拖动旋转 · 滚轮缩放</span>' +
      '</div>' +
      '<div class="viz-stage">' +
        '<canvas class="viz-canvas2d" aria-label="等高线地形图"></canvas>' +
        '<div class="viz-3d" hidden></div>' +
        '<div class="viz-loading" hidden>正在加载 3D 地形…</div>' +
        '<div class="viz-error" hidden></div>' +
      '</div>' +
      '<div class="viz-readout">' +
        '<div class="viz-ro"><span>等高距</span><b data-out="interval2"></b></div>' +
        '<div class="viz-ro"><span>最高点</span><b data-out="max"></b></div>' +
        '<div class="viz-ro"><span>最低点</span><b data-out="min"></b></div>' +
        '<div class="viz-ro"><span>等高线层数</span><b data-out="count"></b></div>' +
      '</div>' +
      '<figcaption>同一地形用等高线图和三维地形显示。<span class="viz-credit">地形为示意数据。</span></figcaption>';

    var figEl = fig;
    var stage = figEl.querySelector('.viz-stage');
    var canvas = figEl.querySelector('.viz-canvas2d');
    var ctx = canvas.getContext('2d');
    var box3d = figEl.querySelector('.viz-3d');
    var loading = figEl.querySelector('.viz-loading');
    var errorBox = figEl.querySelector('.viz-error');
    var resetBtn = figEl.querySelector('.viz-reset');
    var tip3d = figEl.querySelector('.viz-tip3d');
    var intervalInput = figEl.querySelector('input[data-k="interval"]');
    var outs = {};
    [].forEach.call(figEl.querySelectorAll('[data-out]'), function (el) { outs[el.getAttribute('data-out')] = el; });

    function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

    function updateOutputs() {
      var rng = rangeFor(state.preset);
      var lv = levelsFor(state.preset, state.interval);
      outs.interval.textContent = state.interval + ' m';
      outs.interval2.textContent = state.interval + ' m';
      outs.max.textContent = '约 ' + Math.round(rng.max) + ' m';
      outs.min.textContent = '约 ' + Math.round(rng.min) + ' m';
      outs.count.textContent = lv.length + ' 层';
    }

    function renderAll() {
      updateOutputs();
      if (state.view === '2d') draw2d();
      if (state.three) { updateTerrain3d(); render3d(); }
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
      var bg = dark ? '#1c1b18' : '#fffdf8';
      var textC = dark ? '#c8c0b2' : '#6b6457';
      var dimC = dark ? '#8c8578' : '#9c9484';
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssW, cssH);

      var mapW = Math.min(cssW - 24, Math.round((cssH - 28) * 2));
      var mapH = Math.round(mapW / 2);
      if (mapW < 120) { mapW = cssW - 24; mapH = Math.round(mapW / 2); }
      var side = (cssW - mapW - 40) >= 105;
      if (!side) { mapW = cssW - 24; mapH = Math.round(mapW / 2); }
      var mapX = 12, mapY = 8;
      function px(x) { return mapX + (x - CX0) / (CX1 - CX0) * mapW; }
      function py(z) { return mapY + (CZ1 - z) / (CZ1 - CZ0) * mapH; }

      ctx.save();
      ctx.beginPath();
      ctx.rect(mapX, mapY, mapW, mapH);
      ctx.clip();
      ctx.drawImage(getShade(state.preset), mapX, mapY, mapW, mapH);

      // 等高线
      var contours = getContours(state.preset, state.interval);
      ctx.strokeStyle = 'rgba(52,38,20,.72)';
      ctx.lineWidth = 1.1;
      ctx.lineJoin = 'round';
      contours.forEach(function (L) {
        var s = L.segs;
        if (!s.length) return;
        ctx.beginPath();
        for (var k = 0; k < s.length; k += 4) {
          ctx.moveTo(px(s[k]), py(s[k + 1]));
          ctx.lineTo(px(s[k + 2]), py(s[k + 3]));
        }
        ctx.stroke();
      });

      // 河流
      var rng = rangeFor(state.preset);
      if (state.preset === 'valley') {
        ctx.strokeStyle = 'rgba(52,125,180,.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (var z = 0.6; z >= -0.6; z -= 0.02) {
          var rx = 0.05 * Math.sin(z * 4);
          if (z === 0.6) ctx.moveTo(px(rx), py(z)); else ctx.lineTo(px(rx), py(z));
        }
        ctx.stroke();
      }

      // 文字：直接写在对应的线上/点旁
      function label(text, x, y, color, align, size) {
        ctx.font = '600 ' + (size || 11) + 'px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.textAlign = align || 'left';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = 'rgba(255,252,244,.86)';
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
      }
      var labelEvery = Math.max(1, Math.ceil(contours.length / 8));
      contours.forEach(function (L, idx) {
        if (idx % labelEvery !== 0 && idx !== contours.length - 1) return;
        var s = L.segs;
        if (!s.length) return;
        var target = px(-0.55), targetY = py(0.28);
        var best = 0, bestD = 1e9;
        for (var k = 0; k < s.length; k += 4) {
          var mx = (s[k] + s[k + 2]) / 2, mz = (s[k + 1] + s[k + 3]) / 2;
          var d = Math.abs(px(mx) - target) + Math.abs(py(mz) - targetY);
          if (d < bestD) { bestD = d; best = k; }
        }
        var lx = (s[best] + s[best + 2]) / 2, lz = (s[best + 1] + s[best + 3]) / 2;
        label(L.value + '', px(lx), py(lz), '#3c2c15', 'center', 10);
      });

      // 山顶 / 火山口 / 河流标注
      if (state.preset === 'valley') {
        var mxp = rng.maxPt;
        ctx.fillStyle = '#5a3b1e';
        ctx.beginPath();
        ctx.arc(px(mxp.x), py(mxp.z), 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        label('山顶 ' + fmtHeight(rng.max), px(mxp.x) + 8, py(mxp.z) - 9, '#3c2c15', 'left');
        label('河流', px(0.05 * Math.sin(0.2)) + 8, py(0.2), '#1d5f92', 'left');
        label('河谷', px(0.05 * Math.sin(-0.35)) - 8, py(-0.35), '#1d5f92', 'right');
      } else {
        var mnp = rng.minPt, mxp = rng.maxPt;
        ctx.fillStyle = '#2f6fb0';
        ctx.beginPath();
        ctx.arc(px(mnp.x), py(mnp.z), 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        label('火山口 ' + fmtHeight(rng.min), px(mnp.x) + 8, py(mnp.z) - 8, '#1d5f92', 'left');
        label('火山口壁', px(mxp.x), py(mxp.z) - 10, '#3c2c15', 'center');
      }
      ctx.restore();

      // 边框与图例
      ctx.strokeStyle = 'rgba(120,108,88,.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(mapX + 0.5, mapY + 0.5, mapW - 1, mapH - 1);
      function elevBar(x, y, w, h, vertical) {
        var N = 40;
        for (var k = 0; k < N; k++) {
          var t = vertical ? (1 - (k + 0.5) / N) : ((k + 0.5) / N);
          var col = contourColor(t);
          ctx.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
          if (vertical) ctx.fillRect(x, y + k * h / N, w, h / N + 1);
          else ctx.fillRect(x + k * w / N, y, w / N + 1, h);
        }
        ctx.strokeStyle = 'rgba(120,108,88,.65)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      }
      var maxV = Math.round(rng.max), minV = Math.round(rng.min);
      var midV = Math.round((rng.max + rng.min) / 2);
      if (side) {
        var lx0 = mapX + mapW + 16;
        var lh = Math.round(mapH * 0.72), ly0 = mapY + 24;
        elevBar(lx0, ly0, 12, lh, true);
        ctx.fillStyle = textC;
        ctx.font = '11px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('海拔 (m)', lx0, mapY + 4);
        ctx.font = '10px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.fillStyle = dimC;
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'rgba(120,108,88,.55)';
        ctx.beginPath();
        ctx.moveTo(lx0 + 12, ly0); ctx.lineTo(lx0 + 16, ly0);
        ctx.moveTo(lx0 + 12, ly0 + lh / 2); ctx.lineTo(lx0 + 16, ly0 + lh / 2);
        ctx.moveTo(lx0 + 12, ly0 + lh); ctx.lineTo(lx0 + 16, ly0 + lh);
        ctx.stroke();
        ctx.fillText(maxV + '', lx0 + 19, ly0);
        ctx.fillText(midV + '', lx0 + 19, ly0 + lh / 2);
        ctx.fillText(minV + '', lx0 + 19, ly0 + lh);
      } else {
        var lw = Math.round(mapW * 0.56), lh2 = 10, lx1 = mapX, ly1 = mapY + mapH + 18;
        elevBar(lx1, ly1, lw, lh2, false);
        ctx.fillStyle = dimC;
        ctx.font = '10px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('海拔 (m)', lx1, ly1 - 10);
        ctx.fillText(minV + '', lx1, ly1 + lh2 + 10);
        ctx.textAlign = 'center';
        ctx.fillText(midV + '', lx1 + lw / 2, ly1 + lh2 + 10);
        ctx.textAlign = 'right';
        ctx.fillText(maxV + '', lx1 + lw, ly1 + lh2 + 10);
      }
    }

    // ---------- 3D ----------
    function build3d() {
      var THREE = window.THREE;
      var W = box3d.clientWidth || stage.clientWidth;
      var H = box3d.clientHeight || stage.clientHeight;
      if (!W || !H) return;
      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
      var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(W, H, false);
      renderer.domElement.setAttribute('aria-label', '可拖动旋转的三维地形');
      box3d.appendChild(renderer.domElement);
      scene.add(new THREE.AmbientLight(0xffffff, 0.72));
      var light = new THREE.DirectionalLight(0xffffff, 0.9);
      light.position.set(-2.4, 4, 2.2);
      scene.add(light);

      var group = new THREE.Group();
      scene.add(group);
      var labelLayer = document.createElement('div');
      labelLayer.className = 'viz-3d-labels';
      var labelEls = { contour: [] };
      [['peak', '山顶'], ['valley', '河谷'], ['water', '河流']].forEach(function (def) {
        var el = document.createElement('span');
        el.className = 'viz-3d-label lb-axis';
        el.textContent = def[1];
        labelLayer.appendChild(el);
        labelEls[def[0]] = el;
      });
      for (var ci = 0; ci < 6; ci++) {
        var cel = document.createElement('span');
        cel.className = 'viz-3d-label lb-contour';
        cel.style.opacity = '0';
        labelLayer.appendChild(cel);
        labelEls.contour.push(cel);
      }
      box3d.appendChild(labelLayer);

      var orbit = { theta: 0.55, phi: 1.0, r: 2.6 };
      function placeCamera() {
        var target = new THREE.Vector3(0, 0.2, 0);
        var rr = orbit.r * (camera.aspect < 1.6 ? 1.35 : 1);
        camera.position.set(
          target.x + rr * Math.sin(orbit.phi) * Math.sin(orbit.theta),
          target.y + rr * Math.cos(orbit.phi),
          target.z + rr * Math.sin(orbit.phi) * Math.cos(orbit.theta)
        );
        camera.lookAt(target);
      }
      placeCamera();

      var state3d = {
        scene: scene, camera: camera, renderer: renderer, group: group,
        labels: labelEls, orbit: orbit, el: renderer.domElement, placeCamera: placeCamera
      };

      var dragging = false, lastX = 0, lastY = 0;
      renderer.domElement.addEventListener('pointerdown', function (e) {
        dragging = true; lastX = e.clientX; lastY = e.clientY;
        try { renderer.domElement.setPointerCapture(e.pointerId); } catch (err) {}
        renderer.domElement.style.cursor = 'grabbing';
      });
      renderer.domElement.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var dx = e.clientX - lastX, dy = e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        orbit.theta -= dx * 0.008;
        orbit.phi = clamp(orbit.phi - dy * 0.008, 0.35, 1.45);
        placeCamera();
        render3d();
      });
      function endDrag() { dragging = false; renderer.domElement.style.cursor = 'grab'; }
      renderer.domElement.addEventListener('pointerup', endDrag);
      renderer.domElement.addEventListener('pointercancel', endDrag);
      renderer.domElement.addEventListener('wheel', function (e) {
        e.preventDefault();
        orbit.r = clamp(orbit.r + e.deltaY * 0.0012, 2.4, 6.8);
        placeCamera();
        render3d();
      }, { passive: false });

      state3d.resize = function () {
        var w = box3d.clientWidth || stage.clientWidth, h = box3d.clientHeight || stage.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        placeCamera();
        render3d();
      };
      state3d.reset = function () {
        orbit.theta = 0.55; orbit.phi = 1.0; orbit.r = 2.6;
        placeCamera(); render3d();
      };

      state.three = state3d;
      return state3d;
    }

    function updateTerrain3d() {
      var s = state.three;
      if (!s || !window.THREE) return;
      var THREE = window.THREE;
      while (s.group.children.length) {
        var old = s.group.children.pop();
        if (old.geometry) old.geometry.dispose();
        if (old.material) {
          if (old.material.map) old.material.map.dispose();
          old.material.dispose();
        }
      }
      var rng = rangeFor(state.preset);
      var nx = 64, nz = 32;
      var verts = [], cols = [], idx = [];
      function yOf(h) { return (h - rng.min) / (rng.max - rng.min) * 0.62; }
      for (var j = 0; j <= nz; j++) {
        var z = CZ1 - j / nz * (CZ1 - CZ0);
        for (var i = 0; i <= nx; i++) {
          var x = CX0 + i / nx * (CX1 - CX0);
          var h = contourHeight(x, z, state.preset);
          var t = (h - rng.min) / (rng.max - rng.min);
          verts.push(x, yOf(h), z);
          var c = contourColor(t);
          cols.push(c[0] / 255, c[1] / 255, c[2] / 255);
        }
      }
      for (var jj = 0; jj < nz; jj++) {
        for (var ii = 0; ii < nx; ii++) {
          var a = jj * (nx + 1) + ii;
          var b = a + 1;
          var c2 = a + (nx + 1);
          var d = c2 + 1;
          idx.push(a, c2, b, b, c2, d);
        }
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      var mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      s.group.add(mesh);

      // 3D 等高线
      var contours = getContours(state.preset, state.interval);
      var linePos = [];
      contours.forEach(function (L) {
        var y = yOf(L.value) + 0.006;
        var segs = L.segs;
        for (var k = 0; k < segs.length; k += 4) {
          linePos.push(segs[k], y, segs[k + 1], segs[k + 2], y, segs[k + 3]);
        }
      });
      if (linePos.length) {
        var lgeo = new THREE.BufferGeometry();
        lgeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
        var lmat = new THREE.LineBasicMaterial({ color: 0x2f2414, transparent: true, opacity: 0.72 });
        s.group.add(new THREE.LineSegments(lgeo, lmat));
      }

      // 河流
      if (state.preset === 'valley') {
        var rp = [];
        for (var zz = 0.6; zz >= -0.6; zz -= 0.02) {
          var xx = 0.05 * Math.sin(zz * 4);
          var hh = contourHeight(xx, zz, 'valley');
          rp.push(new THREE.Vector3(xx, yOf(hh) + 0.012, zz));
        }
        var rgeo = new THREE.BufferGeometry().setFromPoints(rp);
        s.group.add(new THREE.Line(rgeo, new THREE.LineBasicMaterial({ color: 0x2d86c7, transparent: true, opacity: 0.95 })));
      }

      // 3D 标签内容
      s.labels.peak.textContent = (state.preset === 'crater' ? '火山口壁 ' : '山顶 ') + Math.round(rng.max) + ' m';
      s.labels.water.textContent = state.preset === 'crater' ? ('火山口 ' + Math.round(rng.min) + ' m') : '河流';
      s.labels.valley.textContent = state.preset === 'crater' ? '' : '河谷';
    }

    function render3d() {
      var s = state.three;
      if (!s || !window.THREE) return;
      s.renderer.render(s.scene, s.camera);
      var W = s.el.clientWidth, H = s.el.clientHeight;
      if (!W || !H) return;
      var rng = rangeFor(state.preset);
      function yOf(h) { return (h - rng.min) / (rng.max - rng.min) * 0.62; }
      var tmp = new THREE.Vector3();
      function put(key, x, y, z, dx, dy) {
        var el = s.labels[key];
        if (!el) return;
        tmp.set(x, y, z).project(s.camera);
        var px = (tmp.x * 0.5 + 0.5) * W + dx;
        var py = (-tmp.y * 0.5 + 0.5) * H + dy;
        if (tmp.z >= 1 || px < 10 || px > W - 10 || py < 4 || py > H - 4) { el.style.opacity = '0'; return; }
        el.style.opacity = '1';
        el.style.left = Math.round(px) + 'px';
        el.style.top = Math.round(py) + 'px';
      }
      if (state.preset === 'valley') {
        var mxp = rng.maxPt;
        put('peak', mxp.x, yOf(rng.max), mxp.z, 0, -14);
        var rz = 0.22, rx = 0.05 * Math.sin(rz * 4);
        put('water', rx, yOf(contourHeight(rx, rz, 'valley')), rz, 0, 15);
        var vz = -0.28, vx = 0.05 * Math.sin(vz * 4);
        put('valley', vx, yOf(contourHeight(vx, vz, 'valley')), vz, 0, 15);
      } else {
        var mnp = rng.minPt, mxp2 = rng.maxPt;
        put('water', mnp.x, yOf(rng.min), mnp.z, 0, 14);
        put('peak', mxp2.x, yOf(rng.max), mxp2.z, 0, -14);
        s.labels.valley.style.opacity = '0';
      }

      // 等高线数值直接贴到 3D 线上
      var contours = getContours(state.preset, state.interval);
      var labelEvery = Math.max(1, Math.ceil(contours.length / 6));
      var ci = 0;
      for (var idx = 0; idx < contours.length; idx++) {
        if (!(idx % labelEvery === 0 || idx === contours.length - 1)) continue;
        if (ci >= s.labels.contour.length) break;
        var L = contours[idx];
        var el = s.labels.contour[ci++];
        var segs = L.segs;
        if (!segs.length) { el.style.opacity = '0'; continue; }
        var bestK = 0, bestD = 1e9;
        for (var k = 0; k < segs.length; k += 4) {
          var mx = (segs[k] + segs[k + 2]) / 2, mz = (segs[k + 1] + segs[k + 3]) / 2;
          var dxc = s.camera.position.x - mx, dzc = s.camera.position.z - mz;
          var dd = dxc * dxc + dzc * dzc;
          if (dd < bestD) { bestD = dd; bestK = k; }
        }
        var lx3 = (segs[bestK] + segs[bestK + 2]) / 2;
        var lz3 = (segs[bestK + 1] + segs[bestK + 3]) / 2;
        el.textContent = Math.round(L.value) + ' m';
        tmp.set(lx3, yOf(L.value) + 0.02, lz3).project(s.camera);
        var lpx = (tmp.x * 0.5 + 0.5) * W;
        var lpy = (-tmp.y * 0.5 + 0.5) * H - 8;
        if (tmp.z >= 1 || lpx < 10 || lpx > W - 10 || lpy < 4 || lpy > H - 4) {
          el.style.opacity = '0';
        } else {
          el.style.opacity = '1';
          el.style.left = Math.round(lpx) + 'px';
          el.style.top = Math.round(lpy) + 'px';
        }
      }
      for (; ci < s.labels.contour.length; ci++) s.labels.contour[ci].style.opacity = '0';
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
      if (state.three) {
        updateTerrain3d();
        state.three.resize();
        renderAll();
        return;
      }
      loading.hidden = false;
      loadThree().then(function () {
        try {
          build3d();
          updateTerrain3d();
          loading.hidden = true;
          renderAll();
        } catch (e) {
          loading.hidden = true;
          errorBox.hidden = false;
          errorBox.textContent = '3D 地形初始化失败，已保留 2D 等高线图。';
          state.view = '2d';
          setView('2d');
        }
      }).catch(function () {
        loading.hidden = true;
        errorBox.hidden = false;
        errorBox.textContent = '3D 组件加载失败，请继续使用 2D 等高线图。';
        state.view = '2d';
        setView('2d');
      });
    }

    [].forEach.call(figEl.querySelectorAll('[data-preset]'), function (b) {
      b.addEventListener('click', function () {
        state.preset = b.getAttribute('data-preset');
        [].forEach.call(figEl.querySelectorAll('[data-preset]'), function (x) {
          x.classList.toggle('on', x === b);
        });
        renderAll();
      });
    });
    intervalInput.addEventListener('input', function () {
      state.interval = parseFloat(intervalInput.value);
      renderAll();
    });
    [].forEach.call(figEl.querySelectorAll('[data-view]'), function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
    });
    resetBtn.addEventListener('click', function () {
      if (state.three && state.three.reset) state.three.reset();
    });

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

    renderAll();
  }

  // ================= 热力环流交互演示 =================
  function buildCirc(fig) {
    if (fig.dataset.ready) return;
    fig.dataset.ready = '1';
    var reduce = false;
    try { reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    var state = {
      scenario: 'sea', time: 'day', strength: 70,
      playing: !reduce, offset: 0, visible: true, raf: null
    };

    fig.classList.add('is-enhanced');
    fig.innerHTML =
      '<div class="viz-head"><span class="viz-tag">交互演示</span><h4>热力环流</h4></div>' +
      '<div class="viz-controls">' +
        '<div class="viz-season"><span class="vf-label">场景</span><div>' +
          '<button type="button" data-scenario="sea" class="on">海陆风</button>' +
          '<button type="button" data-scenario="valley">山谷风</button>' +
          '<button type="button" data-scenario="city">城市热岛</button></div></div>' +
        '<div class="viz-season"><span class="vf-label">时段</span><div>' +
          '<button type="button" data-time="day" class="on">白天</button>' +
          '<button type="button" data-time="night">夜晚</button></div></div>' +
        '<label class="viz-field"><span class="vf-label">温差 <output data-out="strength"></output></span>' +
          '<input type="range" data-k="strength" min="20" max="100" step="5" value="70" aria-label="温差"></label>' +
        '<div class="viz-actions"><button type="button" class="viz-play" data-act="play">❚❚ 暂停</button></div>' +
      '</div>' +
      '<div class="viz-stage">' +
        '<canvas class="viz-canvas2d" aria-label="热力环流示意图"></canvas>' +
      '</div>' +
      '<figcaption>热力环流示意。</figcaption>';

    var figEl = fig;
    var stage = figEl.querySelector('.viz-stage');
    var canvas = figEl.querySelector('.viz-canvas2d');
    var ctx = canvas.getContext('2d');
    var playBtn = figEl.querySelector('[data-act="play"]');
    var strengthInput = figEl.querySelector('input[data-k="strength"]');
    var strengthOut = figEl.querySelector('[data-out="strength"]');

    function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

    function updateUI() {
      strengthOut.textContent = state.strength + '%';
      playBtn.textContent = state.playing ? '❚❚ 暂停' : '▶ 播放';
    }

    function draw() {
      var W = canvas.clientWidth, H = canvas.clientHeight;
      if (!W || !H) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var dark = isDark();
      var C = dark ? {
        bg: '#16212b', land: '#2d2c26', sea: '#1e3a52', text: '#f0e9dc', dim: '#b3aa9a',
        hot: '#ff9b6b', cold: '#8fc7ef', loop: '#ffd27a', isobar: '#cfdbe6', halo: 'rgba(6,10,16,.8)',
        sun: '#ffd15c', wave: '#5f9bc8'
      } : {
        bg: '#f5fafd', land: '#ebe1ca', sea: '#cfe5f2', text: '#3b352a', dim: '#6b6457',
        hot: '#b44a32', cold: '#1f5d8c', loop: '#a86a1c', isobar: '#5d6872', halo: 'rgba(255,253,248,.92)',
        sun: '#e0a52c', wave: '#5b9fc9'
      };
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, W, H);
      var groundY = Math.round(H * 0.78);
      var topY = Math.round(H * 0.17);
      var bottomY = groundY - Math.round(Math.min(58, H * 0.18));

      function txt(s, x, y, color, align, size, weight) {
        ctx.font = (weight || 600) + ' ' + (size || 11.5) + 'px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.textAlign = align || 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = C.halo;
        ctx.strokeText(s, x, y);
        ctx.fillStyle = color;
        ctx.fillText(s, x, y);
      }

      function sunMoon() {
        var sx = 28, sy = 26;
        if (state.time === 'day') {
          ctx.strokeStyle = C.sun;
          ctx.fillStyle = C.sun;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(sx, sy, 6, 0, Math.PI * 2);
          ctx.fill();
          for (var a = 0; a < 8; a++) {
            var an = a / 8 * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(sx + Math.cos(an) * 9, sy + Math.sin(an) * 9);
            ctx.lineTo(sx + Math.cos(an) * 13, sy + Math.sin(an) * 13);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = C.text;
          ctx.beginPath();
          ctx.arc(sx, sy, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = C.bg;
          ctx.beginPath();
          ctx.arc(sx + 4, sy - 2, 7.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 场景几何
      var hotX, coldX, hotLeft, coldXs = [];
      if (state.scenario === 'sea') {
        hotLeft = state.time === 'night';
        // 地面/海洋
        ctx.fillStyle = C.land;
        ctx.fillRect(0, groundY, W, H - groundY);
        ctx.fillStyle = C.sea;
        ctx.fillRect(0, groundY, W * 0.46, H - groundY);
        ctx.strokeStyle = C.wave;
        ctx.lineWidth = 1.4;
        for (var wx = 0; wx < W * 0.46; wx += 18) {
          ctx.beginPath();
          ctx.moveTo(wx + 4, groundY + 2);
          ctx.quadraticCurveTo(wx + 10, groundY - 3, wx + 16, groundY + 2);
          ctx.stroke();
        }
        ctx.fillStyle = C.land;
        ctx.beginPath();
        ctx.moveTo(W * 0.46, groundY);
        ctx.lineTo(W * 0.46, groundY - 10);
        ctx.quadraticCurveTo(W * 0.66, groundY - 20, W, groundY - 14);
        ctx.lineTo(W, H);
        ctx.lineTo(W * 0.46, H);
        ctx.closePath();
        ctx.fill();
        hotX = hotLeft ? W * 0.22 : W * 0.74;
        coldX = hotLeft ? W * 0.74 : W * 0.22;
        txt('海洋（' + (hotLeft ? '热' : '冷') + '）', W * 0.23, H - 18, hotLeft ? C.hot : C.cold, 'center', 12);
        txt('陆地（' + (!hotLeft ? '热' : '冷') + '）', W * 0.76, H - 18, !hotLeft ? C.hot : C.cold, 'center', 12);
      } else if (state.scenario === 'valley') {
        hotLeft = state.time === 'night';
        ctx.fillStyle = C.land;
        ctx.fillRect(0, groundY, W, H - groundY);
        ctx.beginPath();
        ctx.moveTo(W * 0.56, groundY);
        ctx.lineTo(W * 0.96, groundY - Math.min(48, H * 0.16));
        ctx.lineTo(W, groundY - Math.min(48, H * 0.16));
        ctx.lineTo(W, H);
        ctx.lineTo(W * 0.56, H);
        ctx.closePath();
        ctx.fill();
        hotX = hotLeft ? W * 0.22 : W * 0.76;
        coldX = hotLeft ? W * 0.76 : W * 0.22;
        txt('谷地（' + (hotLeft ? '热' : '冷') + '）', W * 0.23, H - 18, hotLeft ? C.hot : C.cold, 'center', 12);
        txt('山坡（' + (!hotLeft ? '热' : '冷') + '）', W * 0.79, H - 18, !hotLeft ? C.hot : C.cold, 'center', 12);
      } else {
        // 城市热岛：城区热，两侧郊区冷
        hotLeft = false;
        ctx.fillStyle = C.land;
        ctx.fillRect(0, groundY, W, H - groundY);
        // 建筑物
        var bx = [W * 0.42, W * 0.46, W * 0.50, W * 0.54, W * 0.58];
        var bh = [26, 38, 46, 32, 22];
        for (var b = 0; b < bx.length; b++) {
          ctx.fillStyle = dark ? '#555249' : '#b7ad9d';
          var bw = W * 0.035;
          ctx.fillRect(bx[b] - bw / 2, groundY - bh[b], bw, bh[b]);
        }
        hotX = W * 0.50;
        coldXs = [W * 0.12, W * 0.88];
        txt('郊区（冷）', W * 0.14, H - 18, C.cold, 'center', 12);
        txt('城区（热）', W * 0.50, H - 18, C.hot, 'center', 12);
        txt('郊区（冷）', W * 0.86, H - 18, C.cold, 'center', 12);
      }
      sunMoon();

      // 等压面
      var amp = 4 + state.strength * 0.14;
      var sigma = W * 0.18;
      var isoTarget = (state.scenario === 'city') ? W * 0.5 : hotX;
      function isoY(base, sign) {
        ctx.beginPath();
        for (var x = 0; x <= W; x += 6) {
          var g = Math.exp(-((x - isoTarget) * (x - isoTarget)) / (2 * sigma * sigma));
          var y = base + sign * amp * g;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      }
      var yNearBase = groundY - 26;
      var yUpBase = topY - 4;
      ctx.save();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = C.isobar;
      ctx.globalAlpha = 0.72;
      isoY(yNearBase, 1); ctx.stroke();
      isoY(yUpBase, -1); ctx.stroke();
      ctx.restore();
      // 等压面文字写在线上
      var nearLblX = W - 8;
      var nearY = yNearBase + amp * Math.exp(-Math.pow((nearLblX - isoTarget), 2) / (2 * sigma * sigma));
      txt('近地面等压面', nearLblX, nearY - 9, C.text, 'right', 10.5, 500);
      var upLblX = state.scenario === 'city' ? W * 0.30 : W * 0.44;
      var upY = yUpBase - amp * Math.exp(-Math.pow((upLblX - isoTarget), 2) / (2 * sigma * sigma));
      txt('高空等压面', upLblX, upY - 9, C.text, 'left', 10.5, 500);

      // 气压标签
      txt('低压', hotX, groundY - 7, C.hot, 'center', 11);
      txt('高压', hotX, topY - 18, C.hot, 'center', 11);
      if (state.scenario === 'city') {
        txt('高压', coldXs[0], groundY - 7, C.cold, 'center', 11);
        txt('低压', coldXs[0], topY - 18, C.cold, 'center', 11);
      } else {
        txt('高压', coldX, groundY - 7, C.cold, 'center', 11);
        txt('低压', coldX, topY - 18, C.cold, 'center', 11);
      }

      // 环流圈
      function loopPoint(cx, cy, ax, ay, angle, dir) {
        var th = angle * dir;
        var c = Math.cos(th), s = Math.sin(th);
        var x = cx + ax * (c >= 0 ? 1 : -1) * Math.pow(Math.abs(c), 0.64);
        var y = cy + ay * (s >= 0 ? 1 : -1) * Math.pow(Math.abs(s), 0.64);
        return [x, y];
      }
      function drawLoop(cx, cy, ax, ay, dir) {
        ctx.strokeStyle = C.loop;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (var i = 0; i <= 96; i++) {
          var p = loopPoint(cx, cy, ax, ay, i / 96 * Math.PI * 2, dir);
          if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
        // 箭头
        [0.5, 2.1, 3.7, 5.3].forEach(function (ang) {
          var a = loopPoint(cx, cy, ax, ay, ang - 0.04, dir);
          var b = loopPoint(cx, cy, ax, ay, ang + 0.04, dir);
          var tx = b[0] - a[0], ty = b[1] - a[1];
          var tl = Math.hypot(tx, ty) || 1;
          tx /= tl; ty /= tl;
          var px = b[0], py = b[1];
          var sz = 7;
          ctx.fillStyle = C.loop;
          ctx.beginPath();
          ctx.moveTo(px + tx * sz, py + ty * sz);
          ctx.lineTo(px - tx * sz + ty * sz * 0.55, py - ty * sz - tx * sz * 0.55);
          ctx.lineTo(px - tx * sz - ty * sz * 0.55, py - ty * sz + tx * sz * 0.55);
          ctx.closePath();
          ctx.fill();
        });
        // 流动粒子
        var n = 8;
        for (var k = 0; k < n; k++) {
          var ang2 = (state.offset + k / n * Math.PI * 2) % (Math.PI * 2);
          var p2 = loopPoint(cx, cy, ax, ay, ang2, dir);
          ctx.fillStyle = C.loop;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.arc(p2[0], p2[1], 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      var midY = (topY + bottomY) / 2;
      var halfH = (bottomY - topY) / 2;
      if (state.scenario === 'city') {
        drawLoop(W * 0.30, midY, W * 0.20, halfH, -1);
        drawLoop(W * 0.70, midY, W * 0.20, halfH, 1);
        txt('近地面：郊区 → 城区', W * 0.50, groundY - 30 - 22, C.dim, 'center', 10.5, 500);
      } else {
        var cx = (hotX + coldX) / 2;
        var ax = Math.abs(hotX - coldX) / 2 * 1.15;
        var dir = hotLeft ? 1 : -1;
        drawLoop(cx, midY, ax, halfH, dir);
        var windName;
        if (state.scenario === 'sea') windName = (state.time === 'day') ? '海风：海洋 → 陆地' : '陆风：陆地 → 海洋';
        else windName = (state.time === 'day') ? '谷风：谷地 → 山坡' : '山风：山坡 → 谷地';
        txt(windName, W * 0.5, groundY - 34, C.text, 'center', 10.5, 500);
      }
    }

    function loop(ts) {
      if (!state.playing || !state.visible) { state.raf = null; return; }
      if (!loop.last) loop.last = ts;
      var dt = Math.min(80, ts - loop.last) / 1000;
      loop.last = ts;
      state.offset = (state.offset + dt * (0.35 + state.strength / 100 * 0.85)) % (Math.PI * 2);
      draw();
      state.raf = requestAnimationFrame(loop);
    }
    function startLoop() {
      if (state.raf) return;
      loop.last = 0;
      state.raf = requestAnimationFrame(loop);
    }
    function stopLoop() {
      if (state.raf) cancelAnimationFrame(state.raf);
      state.raf = null;
    }
    function play(v) {
      state.playing = v;
      updateUI();
      if (v && state.visible) startLoop(); else { stopLoop(); draw(); }
    }

    [].forEach.call(figEl.querySelectorAll('[data-scenario]'), function (b) {
      b.addEventListener('click', function () {
        state.scenario = b.getAttribute('data-scenario');
        [].forEach.call(figEl.querySelectorAll('[data-scenario]'), function (x) {
          x.classList.toggle('on', x === b);
        });
        draw();
      });
    });
    [].forEach.call(figEl.querySelectorAll('[data-time]'), function (b) {
      b.addEventListener('click', function () {
        state.time = b.getAttribute('data-time');
        [].forEach.call(figEl.querySelectorAll('[data-time]'), function (x) {
          x.classList.toggle('on', x === b);
        });
        draw();
      });
    });
    strengthInput.addEventListener('input', function () {
      state.strength = parseFloat(strengthInput.value);
      updateUI();
      draw();
    });
    playBtn.addEventListener('click', function () {
      play(!state.playing);
    });

    if (window.ResizeObserver) {
      new ResizeObserver(function () { draw(); }).observe(stage);
    } else {
      window.addEventListener('resize', draw);
    }
    if (window.MutationObserver) {
      new MutationObserver(function () { draw(); }).observe(document.documentElement, {
        attributes: true, attributeFilter: ['data-theme']
      });
    }
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (es) {
        state.visible = es[0].isIntersecting;
        if (state.visible && state.playing) startLoop(); else stopLoop();
      }, { threshold: 0.05 }).observe(stage);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopLoop();
      else if (state.playing && state.visible) startLoop();
    });

    updateUI();
    draw();
    if (state.playing) startLoop();
  }

  // ================= 三圈环流与气压带风带 =================
  function buildBelt(fig) {
    if (fig.dataset.ready) return;
    fig.dataset.ready = '1';
    var reduce = false;
    try { reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    var state = { mode: 'jul', playing: !reduce, offset: 0, visible: true, raf: null, view: '2d', rotLon: 20, rotLat: 12 };

    fig.classList.add('is-enhanced');
    fig.innerHTML =
      '<div class="viz-head"><span class="viz-tag">交互演示</span><h4>三圈环流与气压带风带</h4></div>' +
      '<div class="viz-controls">' +
        '<div class="viz-season"><span class="vf-label">月份</span><div>' +
          '<button type="button" data-mode="jan">1 月</button>' +
          '<button type="button" data-mode="jul" class="on">7 月</button></div></div>' +
        '<div class="viz-actions"><button type="button" class="viz-play" data-act="play">❚❚ 暂停</button></div>' +
      '</div>' +
      '<div class="viz-toolbar">' +
        '<div class="viz-tabs" role="tablist" aria-label="视图切换">' +
          '<button type="button" class="on" data-view="2d" role="tab" aria-selected="true">2D 剖面</button>' +
          '<button type="button" data-view="3d" role="tab" aria-selected="false">3D 地球</button>' +
        '</div>' +
        '<button type="button" class="viz-reset" data-act="reset" hidden>重置视角</button>' +
        '<span class="viz-tip3d" hidden>拖动旋转</span>' +
      '</div>' +
      '<div class="viz-stage"><canvas class="viz-canvas2d" aria-label="三圈环流与气压带风带示意图"></canvas>' +
        '<div class="viz-loading" hidden>正在加载 3D 地球…</div>' +
        '<div class="viz-error" hidden></div></div>' +
      '<div class="viz-readout">' +
        '<div class="viz-ro"><span>北半球季节</span><b data-out="season"></b></div>' +
        '<div class="viz-ro"><span>气压带位置</span><b data-out="shift"></b></div>' +
        '<div class="viz-ro"><span>太阳直射点</span><b data-out="sun"></b></div>' +
      '</div>' +
      '<figcaption>三圈环流与气压带风带示意。</figcaption>';

    var figEl = fig;
    var stage = figEl.querySelector('.viz-stage');
    var canvas = figEl.querySelector('.viz-canvas2d');
    var ctx = canvas.getContext('2d');
    var playBtn = figEl.querySelector('[data-act="play"]');
    var loading = figEl.querySelector('.viz-loading');
    var errorBox = figEl.querySelector('.viz-error');
    var resetBtn = figEl.querySelector('.viz-reset');
    var tip3d = figEl.querySelector('.viz-tip3d');
    var outs = {};
    [].forEach.call(figEl.querySelectorAll('[data-out]'), function (el) { outs[el.getAttribute('data-out')] = el; });
    function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

    function updateUI() {
      playBtn.textContent = state.playing ? '❚❚ 暂停' : '▶ 播放';
      var jul = state.mode === 'jul';
      outs.season.textContent = jul ? '夏季' : '冬季';
      outs.shift.textContent = jul ? '偏北' : '偏南';
      outs.sun.textContent = jul ? '北半球' : '南半球';
    }

    function draw() {
      if (state.view === '3d') { drawGlobe(); return; }
      var W = canvas.clientWidth, H = canvas.clientHeight;
      if (!W || !H) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var dark = isDark();
      var C = dark ? {
        bg: '#16212b', ground: '#2d2c26', text: '#f0e9dc', dim: '#b3aa9a',
        low: '#ff9b6b', high: '#8fc7ef', loop: '#ffd27a', wind: '#a8d5f2',
        halo: 'rgba(6,10,16,.8)', grid: 'rgba(255,255,255,.10)'
      } : {
        bg: '#f5fafd', ground: '#ebe1ca', text: '#3b352a', dim: '#6b6457',
        low: '#b44a32', high: '#1f5d8c', loop: '#a86a1c', wind: '#1d5f8f',
        halo: 'rgba(255,253,248,.92)', grid: 'rgba(31,58,95,.10)'
      };
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, W, H);

      var margin = W < 430 ? 20 : 46;
      var x0 = margin, x1 = W - margin;
      var groundY = Math.round(H * 0.78);
      var topY = Math.round(H * 0.20);
      var bottomY = groundY - Math.round(Math.min(52, H * 0.16));
      var shift = state.mode === 'jul' ? 8 : -8;
      function sx(lat) { return x0 + (lat + 90) / 180 * (x1 - x0); }
      function shifted(lat) { return clamp(lat + shift, -90, 90); }
      var small = W < 430;
      var fs = small ? 9.5 : 11;

      // 地面
      ctx.fillStyle = C.ground;
      ctx.fillRect(0, groundY, W, H - groundY);
      ctx.strokeStyle = C.dim;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, groundY);
      ctx.lineTo(x1, groundY);
      ctx.stroke();
      ctx.globalAlpha = 1;

      function txt(s, x, y, color, align, size, weight) {
        ctx.font = (weight || 600) + ' ' + (size || fs) + 'px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.textAlign = align || 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = C.halo;
        ctx.strokeText(s, x, y);
        ctx.fillStyle = color;
        ctx.fillText(s, x, y);
      }

      // 纬度刻度
      [[-90, '90°S', 'left'], [-60, '60°S', 'center'], [-30, '30°S', 'center'],
       [0, '0°', 'center'], [30, '30°N', 'center'], [60, '60°N', 'center'], [90, '90°N', 'right']].forEach(function (t) {
        var x = sx(t[0]);
        ctx.strokeStyle = C.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, topY);
        ctx.lineTo(x, groundY);
        ctx.stroke();
        var tx = x;
        if (t[0] === -90) tx = x0 + 2;
        if (t[0] === 90) tx = x1 - 2;
        txt(t[1], tx, H - 10, C.dim, t[2], small ? 9.5 : 10.5, 500);
      });

      // 气压带（随月份平移）
      var belts = [
        { lat: 0, name: '赤道低压', kind: 'low', row: 0 },
        { lat: 30, name: '副高', kind: 'high', row: 1 },
        { lat: -30, name: '副高', kind: 'high', row: 1 },
        { lat: 60, name: '副极地低压', kind: 'low', row: 0 },
        { lat: -60, name: '副极地低压', kind: 'low', row: 0 },
        { lat: 90, name: '极地高压', kind: 'high', row: 1 },
        { lat: -90, name: '极地高压', kind: 'high', row: 1 }
      ];
      belts.forEach(function (b) {
        var la = shifted(b.lat);
        var x = sx(la);
        var wBand = Math.max(10, Math.abs(sx(la + 4) - sx(la - 4)));
        ctx.fillStyle = b.kind === 'low' ? C.low : C.high;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x - wBand / 2, groundY - 5, wBand, 10);
        ctx.globalAlpha = 1;
        var ly = groundY + (b.row === 0 ? 18 : 38);
        var align = 'center';
        if (b.lat === 90) { x = x1 - 2; align = 'right'; }
        if (b.lat === -90) { x = x0 + 2; align = 'left'; }
        txt(b.name, x, ly, b.kind === 'low' ? C.low : C.high, align, small ? 9.5 : 10.5);
      });

      // 三圈环流
      function loopPoint(cx, cy, ax, ay, angle, dir) {
        var th = angle * dir;
        var c = Math.cos(th), s = Math.sin(th);
        return [
          cx + ax * (c >= 0 ? 1 : -1) * Math.pow(Math.abs(c), 0.64),
          cy + ay * (s >= 0 ? 1 : -1) * Math.pow(Math.abs(s), 0.64)
        ];
      }
      function drawLoop(la, lb, dir) {
        var lo = Math.min(shifted(la), shifted(lb));
        var hi = Math.max(shifted(la), shifted(lb));
        var xa = sx(lo), xb = sx(hi);
        var cx = (xa + xb) / 2, ax = (xb - xa) / 2 * 0.9;
        var cy = (topY + bottomY) / 2, ay = (bottomY - topY) / 2;
        ctx.strokeStyle = C.loop;
        ctx.globalAlpha = 0.52;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (var i = 0; i <= 80; i++) {
          var p = loopPoint(cx, cy, ax, ay, i / 80 * Math.PI * 2, dir);
          if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
        [0.5, 2.1, 3.7, 5.3].forEach(function (ang) {
          var a = loopPoint(cx, cy, ax, ay, ang - 0.05, dir);
          var b = loopPoint(cx, cy, ax, ay, ang + 0.05, dir);
          var tx = b[0] - a[0], ty = b[1] - a[1];
          var tl = Math.hypot(tx, ty) || 1;
          tx /= tl; ty /= tl;
          var px = b[0], py = b[1], sz = small ? 5.5 : 7;
          ctx.fillStyle = C.loop;
          ctx.beginPath();
          ctx.moveTo(px + tx * sz, py + ty * sz);
          ctx.lineTo(px - tx * sz + ty * sz * 0.55, py - ty * sz - tx * sz * 0.55);
          ctx.lineTo(px - tx * sz - ty * sz * 0.55, py - ty * sz + tx * sz * 0.55);
          ctx.closePath();
          ctx.fill();
        });
        var n = 6;
        for (var k = 0; k < n; k++) {
          var ang2 = (state.offset + k / n * Math.PI * 2) % (Math.PI * 2);
          var p2 = loopPoint(cx, cy, ax, ay, ang2, dir);
          ctx.fillStyle = C.loop;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.arc(p2[0], p2[1], small ? 1.9 : 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      // NH: Hadley +1, Ferrel -1, Polar +1；SH: Hadley -1, Ferrel +1, Polar -1
      drawLoop(0, 30, 1);
      drawLoop(30, 60, -1);
      drawLoop(60, 90, 1);
      drawLoop(-30, 0, -1);
      drawLoop(-60, -30, 1);
      drawLoop(-90, -60, -1);
      // 环流名称
      [[15, '低纬环流'], [45, '中纬环流'], [75, '高纬环流'],
       [-15, '低纬环流'], [-45, '中纬环流'], [-75, '高纬环流']].forEach(function (c) {
        txt(c[1], sx(shifted(c[0])), small ? 12 : 16, C.dim, 'center', small ? 9 : 10, 500);
      });

      // 近地面风带箭头
      var bands = [
        { a: 0, b: 30, from: 30, to: 0, label: '东北信风' },
        { a: 30, b: 60, from: 30, to: 60, label: '盛行西风' },
        { a: 60, b: 90, from: 90, to: 60, label: '极地东风' },
        { a: -30, b: 0, from: -30, to: 0, label: '东南信风' },
        { a: -60, b: -30, from: -30, to: -60, label: '盛行西风' },
        { a: -90, b: -60, from: -90, to: -60, label: '极地东风' }
      ];
      var wy = groundY - (small ? 18 : 22);
      bands.forEach(function (bd) {
        var lx = Math.min(sx(shifted(bd.a)), sx(shifted(bd.b)));
        var hx = Math.max(sx(shifted(bd.a)), sx(shifted(bd.b)));
        var cx = (lx + hx) / 2;
        var half = (hx - lx) * 0.28;
        var xs = sx(shifted(bd.from));
        var xe = sx(shifted(bd.to));
        var sgn = xe >= xs ? 1 : -1;
        xs = clamp(xs, lx + 4, hx - 4);
        xe = clamp(xe, lx + 4, hx - 4);
        if (Math.abs(xe - xs) < 8) return;
        ctx.strokeStyle = C.wind;
        ctx.fillStyle = C.wind;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(xs, wy);
        ctx.lineTo(xe, wy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(xe, wy);
        ctx.lineTo(xe - sgn * 7, wy - 4);
        ctx.lineTo(xe - sgn * 7, wy + 4);
        ctx.closePath();
        ctx.fill();
        txt(bd.label, cx, wy - 14, C.wind, 'center', small ? 9 : 10, 500);
      });
    }

    var earthPromise = null, earthPixels = null;
    var texCache = null, texKey = '';
    var globeReady = false;
    function loadEarth() {
      if (earthPromise) return earthPromise;
      earthPromise = new Promise(function (resolve, reject) {
        var img = new Image();
        img.onload = function () {
          try {
            var c = document.createElement('canvas');
            c.width = 1024; c.height = 512;
            var g = c.getContext('2d');
            g.drawImage(img, 0, 0, 1024, 512);
            earthPixels = g.getImageData(0, 0, 1024, 512);
            resolve();
          } catch (err) { reject(err); }
        };
        img.onerror = function () { reject(new Error('earth map failed')); };
        img.src = MAP_SRC;
      });
      return earthPromise;
    }
    function ensureGlobe() {
      if (globeReady) return Promise.resolve();
      return Promise.all([loadD3Geo(), loadEarth()]).then(function () { globeReady = true; });
    }
    function wrapLon(l) {
      l = ((l + 180) % 360 + 360) % 360 - 180;
      return l;
    }
    function globeVisible(lat, lon) {
      var p = lat * D2R, l = lon * D2R;
      var p0 = state.rotLat * D2R, l0 = state.rotLon * D2R;
      return Math.sin(p) * Math.sin(p0) + Math.cos(p) * Math.cos(p0) * Math.cos(l - l0) > 0.03;
    }
    function globeTexture(R) {
      var size = Math.round(Math.min(420, Math.max(190, 2 * R * 1.15)));
      var key = size + '|' + state.rotLon.toFixed(1) + '|' + state.rotLat.toFixed(1);
      if (texCache && key === texKey) return texCache;
      texKey = key;
      var c = document.createElement('canvas');
      c.width = size; c.height = size;
      var g = c.getContext('2d');
      var img = g.createImageData(size, size);
      var data = img.data;
      var px = earthPixels.data, iw = earthPixels.width, ih = earthPixels.height;
      var lon0 = state.rotLon * D2R, lat0 = state.rotLat * D2R;
      var sin0 = Math.sin(lat0), cos0 = Math.cos(lat0);
      for (var j = 0; j < size; j++) {
        var v = 1 - (j + 0.5) / size * 2;
        for (var i = 0; i < size; i++) {
          var u = (i + 0.5) / size * 2 - 1;
          var idx = (j * size + i) * 4;
          var rho2 = u * u + v * v;
          if (rho2 > 1) { data[idx + 3] = 0; continue; }
          var lat, lon;
          var rho = Math.sqrt(rho2);
          if (rho < 1e-6) { lat = lat0; lon = lon0; }
          else {
            var cang = Math.asin(Math.min(1, rho));
            var sinc = Math.sin(cang), cosc = Math.cos(cang);
            lat = Math.asin(Math.max(-1, Math.min(1, cosc * sin0 + (v * sinc * cos0) / rho)));
            lon = lon0 + Math.atan2(u * sinc, rho * cos0 * cosc - v * sin0 * sinc);
          }
          var latD = lat * R2D, lonD = lon * R2D;
          var mx = Math.floor((lonD + 180) / 360 * iw);
          mx = ((mx % iw) + iw) % iw;
          var my = Math.floor((90 - latD) / 180 * ih);
          my = Math.max(0, Math.min(ih - 1, my));
          var mi = (my * iw + mx) * 4;
          var shade = 1.04 + 0.26 * Math.sqrt(Math.max(0, 1 - rho2));
          data[idx] = Math.min(255, Math.round(px[mi] * shade));
          data[idx + 1] = Math.min(255, Math.round(px[mi + 1] * shade));
          data[idx + 2] = Math.min(255, Math.round(px[mi + 2] * shade));
          data[idx + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      texCache = c;
      return c;
    }
    function bandPoly(latCenter, hw) {
      var lo = Math.max(-89.5, Math.min(89.5, latCenter - hw));
      var hi = Math.max(-89.5, Math.min(89.5, latCenter + hw));
      var ring = [];
      for (var l = -180; l <= 180; l += 12) ring.push([l, lo]);
      for (var l2 = 180; l2 >= -180; l2 -= 12) ring.push([l2, hi]);
      return { type: 'Polygon', coordinates: [ring] };
    }
    function drawGlobe() {
      var W = canvas.clientWidth, H = canvas.clientHeight;
      if (!W || !H) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var dark = isDark();
      var C = {
        bg: dark ? '#16212b' : '#f5fafd',
        low: dark ? '#ff9b6b' : '#ff8556',
        high: dark ? '#8fc7ef' : '#82c9ff',
        wind: dark ? '#a8d5f2' : '#bff4ff',
        halo: 'rgba(5,11,18,.88)'
      };
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      if (!globeReady || !window.d3 || !earthPixels) return;
      var d3 = window.d3;
      var R = Math.min(W * 0.40, H * 0.43);
      var cx = W / 2, cy = H * 0.5;
      ctx.drawImage(globeTexture(R), cx - R, cy - R, 2 * R, 2 * R);
      var projection = d3.geoOrthographic().scale(R).translate([cx, cy]).rotate([-state.rotLon, -state.rotLat, 0]);
      var path = d3.geoPath(projection, ctx);
      var small = W < 430;
      var fs = small ? 9 : 11;
      function txt(s2, x, y, color, align, size) {
        var st = align === 'right' ? x - 4 : x + 4;
        ctx.font = '600 ' + (size || fs) + 'px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.textAlign = align || 'left';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = C.halo;
        ctx.strokeText(s2, st, y);
        ctx.fillStyle = color;
        ctx.fillText(s2, st, y);
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();
      // 经纬网
      ctx.beginPath();
      path(d3.geoGraticule().step([30, 30])());
      ctx.strokeStyle = 'rgba(255,255,255,.28)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      var shift = state.mode === 'jul' ? 8 : -8;
      // 气压带
      var belts = [
        { lat: 0, kind: 'low', name: '赤道低压' },
        { lat: 30, kind: 'high', name: '副高' }, { lat: -30, kind: 'high', name: '副高' },
        { lat: 60, kind: 'low', name: '副极地低压' }, { lat: -60, kind: 'low', name: '副极地低压' },
        { lat: 90, kind: 'high', name: '极地高压' }, { lat: -90, kind: 'high', name: '极地高压' }
      ];
      var bandW = Math.max(5, R * 2 * Math.sin(7 * D2R));
      belts.forEach(function (b) {
        var la = clamp(b.lat + shift, -90, 90);
        var line = [];
        for (var l2 = -180; l2 <= 180; l2 += 6) line.push([l2, la]);
        ctx.beginPath();
        path({ type: 'LineString', coordinates: line });
        ctx.strokeStyle = b.kind === 'low' ? C.low : C.high;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = bandW;
        ctx.lineCap = 'butt';
        ctx.stroke();
        ctx.globalAlpha = 1;
      });
      // 风带流线
      var windBands = [
        { a: 30, b: 0, dLon: -42, mid: 15, label: '东北信风' },
        { a: 30, b: 60, dLon: 42, mid: 45, label: '盛行西风' },
        { a: 90, b: 60, dLon: -42, mid: 75, label: '极地东风' },
        { a: -30, b: 0, dLon: -42, mid: -15, label: '东南信风' },
        { a: -30, b: -60, dLon: 42, mid: -45, label: '盛行西风' },
        { a: -90, b: -60, dLon: -42, mid: -75, label: '极地东风' }
      ];
      var lonStarts = [0, 72, 144, 216, 288];
      var windLines = [];
      windBands.forEach(function (b, bi) {
        var latA = clamp(b.a + shift, -90, 90), latB = clamp(b.b + shift, -90, 90);
        lonStarts.forEach(function (l0, li) {
          var pts = [];
          var lat, lon;
          for (var k = 0; k <= 24; k++) {
            var s2 = k / 24;
            lat = latA + (latB - latA) * s2;
            lon = wrapLon(l0 + b.dLon * s2);
            pts.push([lon, lat]);
          }
          ctx.beginPath();
          ctx.strokeStyle = C.wind;
          ctx.globalAlpha = 0.68;
          ctx.lineWidth = 1.5;
          path({ type: 'LineString', coordinates: pts });
          ctx.stroke();
          ctx.globalAlpha = 1;
          // 箭头
          var sA = 0.76, sB = 0.82;
          var lat1 = latA + (latB - latA) * sA, lon1 = wrapLon(l0 + b.dLon * sA);
          var lat2 = latA + (latB - latA) * sB, lon2 = wrapLon(l0 + b.dLon * sB);
          if (globeVisible(lat1, lon1) && globeVisible(lat2, lon2)) {
            var p1 = projection([lon1, lat1]), p2 = projection([lon2, lat2]);
            if (p1 && p2) {
              var ax = p2[0] - p1[0], ay = p2[1] - p1[1];
              var al = Math.hypot(ax, ay);
              if (al > 0.8) {
                ax /= al; ay /= al;
                var sz = small ? 4.5 : 5.8;
                ctx.beginPath();
                ctx.moveTo(p2[0] + ax * sz, p2[1] + ay * sz);
                ctx.lineTo(p2[0] - ax * sz + ay * sz * 0.6, p2[1] - ay * sz - ax * sz * 0.6);
                ctx.lineTo(p2[0] - ax * sz - ay * sz * 0.6, p2[1] - ay * sz + ax * sz * 0.6);
                ctx.closePath();
                ctx.fillStyle = C.wind;
                ctx.fill();
              }
            }
          }
          windLines.push({ pts: pts, line: bi * lonStarts.length + li });
        });
      });
      // 流动粒子
      windLines.forEach(function (line) {
        var pts = line.pts;
        for (var j = 0; j < 2; j++) {
          var s3 = (state.offset * 0.16 + line.line * 0.11 + j * 0.5) % 1;
          var idx2 = s3 * (pts.length - 1);
          var i0 = Math.floor(idx2), i1 = Math.min(pts.length - 1, i0 + 1), k2 = idx2 - i0;
          var lon = pts[i0][0] + (pts[i1][0] - pts[i0][0]) * k2;
          var lat = pts[i0][1] + (pts[i1][1] - pts[i0][1]) * k2;
          if (!globeVisible(lat, lon)) continue;
          var p = projection([lon, lat]);
          if (!p) continue;
          ctx.fillStyle = C.wind;
          ctx.globalAlpha = 0.95;
          ctx.beginPath();
          ctx.arc(p[0], p[1], small ? 2 : 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.globalAlpha = 1;
      ctx.restore();
      // 气压带文字（左侧）
      belts.forEach(function (b) {
        var la = Math.max(-86, Math.min(86, b.lat + shift));
        var lonL = wrapLon(state.rotLon - 38);
        if (!globeVisible(la, lonL)) return;
        var p = projection([lonL, la]);
        if (!p || p[0] < 8 || p[0] > W - 8 || p[1] < 8 || p[1] > H - 8) return;
        txt(b.name, p[0], p[1], b.kind === 'low' ? C.low : C.high, 'right', fs);
      });
      // 风带文字（右侧）
      windBands.forEach(function (b) {
        var la = Math.max(-82, Math.min(82, b.mid + shift));
        var lonR = wrapLon(state.rotLon + 38);
        if (!globeVisible(la, lonR)) return;
        var p = projection([lonR, la]);
        if (!p || p[0] < 8 || p[0] > W - 8 || p[1] < 8 || p[1] > H - 8) return;
        txt(b.label, p[0], p[1], C.wind, 'left', fs);
      });
      // 球体轮廓
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    function setView(view) {
      state.view = view;
      [].forEach.call(figEl.querySelectorAll('[data-view]'), function (b) {
        var on = b.getAttribute('data-view') === view;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      resetBtn.hidden = view !== '3d';
      tip3d.hidden = view !== '3d';
      stage.classList.toggle('mode-globe', view === '3d');
      canvas.setAttribute('aria-label', view === '3d' ? '可拖动旋转的三维地球' : '三圈环流与气压带风带示意图');
      if (view !== '3d') {
        loading.hidden = true;
        errorBox.hidden = true;
        draw();
        return;
      }
      errorBox.hidden = true;
      loading.hidden = false;
      ensureGlobe().then(function () {
        loading.hidden = true;
        draw();
      }).catch(function () {
        loading.hidden = true;
        errorBox.hidden = false;
        errorBox.textContent = '3D 地球加载失败，已切回 2D 剖面。';
        setView('2d');
      });
    }

    // 3D 拖动旋转
    var dragging = false, dragX = 0, dragY = 0;
    canvas.addEventListener('pointerdown', function (e) {
      if (state.view !== '3d') return;
      dragging = true; dragX = e.clientX; dragY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      canvas.style.cursor = 'grabbing';
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging || state.view !== '3d') return;
      var dx = e.clientX - dragX, dy = e.clientY - dragY;
      dragX = e.clientX; dragY = e.clientY;
      state.rotLon = wrapLon(state.rotLon - dx * 0.35);
      state.rotLat = clamp(state.rotLat + dy * 0.35, -80, 80);
      draw();
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      canvas.style.cursor = state.view === '3d' ? 'grab' : '';
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    function loop(ts) {
      if (!state.playing || !state.visible) { state.raf = null; return; }
      if (!loop.last) loop.last = ts;
      var dt = Math.min(80, ts - loop.last) / 1000;
      loop.last = ts;
      state.offset = (state.offset + dt * 0.85) % (Math.PI * 2);
      draw();
      state.raf = requestAnimationFrame(loop);
    }
    function startLoop() {
      if (state.raf) return;
      loop.last = 0;
      state.raf = requestAnimationFrame(loop);
    }
    function stopLoop() {
      if (state.raf) cancelAnimationFrame(state.raf);
      state.raf = null;
    }
    function play(v) {
      state.playing = v;
      updateUI();
      if (v && state.visible) startLoop(); else { stopLoop(); draw(); }
    }

    [].forEach.call(figEl.querySelectorAll('[data-mode]'), function (b) {
      b.addEventListener('click', function () {
        state.mode = b.getAttribute('data-mode');
        [].forEach.call(figEl.querySelectorAll('[data-mode]'), function (x) {
          x.classList.toggle('on', x === b);
        });
        updateUI();
        draw();
      });
    });
    [].forEach.call(figEl.querySelectorAll('[data-view]'), function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
    });
    resetBtn.addEventListener('click', function () {
      state.rotLon = 20; state.rotLat = 12;
      draw();
    });
    playBtn.addEventListener('click', function () { play(!state.playing); });
    if (window.ResizeObserver) new ResizeObserver(function () { draw(); }).observe(stage);
    else window.addEventListener('resize', draw);
    if (window.MutationObserver) {
      new MutationObserver(function () { draw(); }).observe(document.documentElement, {
        attributes: true, attributeFilter: ['data-theme']
      });
    }
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (es) {
        state.visible = es[0].isIntersecting;
        if (state.visible && state.playing) startLoop(); else stopLoop();
      }, { threshold: 0.05 }).observe(stage);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopLoop();
      else if (state.playing && state.visible) startLoop();
    });
    updateUI();
    draw();
    if (state.playing) startLoop();
  }

  function start() {
    [].forEach.call(document.querySelectorAll('[data-viz="solar"]'), build);
    [].forEach.call(document.querySelectorAll('[data-viz="contour"]'), buildContour);
    [].forEach.call(document.querySelectorAll('[data-viz="circ"]'), buildCirc);
    [].forEach.call(document.querySelectorAll('[data-viz="belt"]'), buildBelt);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
