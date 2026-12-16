/* 站内问答：不接模型，靠本站索引做检索。
   点开才载入 qa-index.js（约 87KB），平时不占带宽。
   匹配用中文二元组 + 英文词，按 条目名 > 小节 > 正文 加权，命中片段高亮。 */
(function () {
  'use strict';
  if (window.__qaWidget) return;
  window.__qaWidget = true;

  var IDX = null, loading = false, callbacks = [];

  var CSS = `
.qa-btn{
  position:fixed; right:18px; bottom:66px; z-index:80;
  display:inline-flex; align-items:center; gap:7px;
  padding:9px 15px 9px 12px; border:1px solid #1f3a5f; border-radius:22px;
  background:#1f3a5f; color:#fff; font:13px/1 "Segoe UI","Microsoft YaHei",sans-serif;
  cursor:pointer; box-shadow:0 8px 20px rgba(31,58,95,.22);
  transition:background .15s, transform .15s;
}
.qa-btn:hover{background:#264a76}
.qa-btn .ic{
  width:16px; height:16px; border:1.5px solid currentColor; border-radius:8px;
  position:relative;
}
.qa-btn .ic::after{
  content:""; position:absolute; right:-3px; bottom:-3px; width:6px; height:1.6px;
  background:currentColor; transform:rotate(45deg); border-radius:1px;
}

.qa-panel{
  position:fixed; right:18px; bottom:118px; z-index:81;
  width:min(400px, calc(100vw - 36px)); max-height:min(72vh, 640px);
  display:flex; flex-direction:column;
  background:#fffdf8; border:1px solid var(--line, #e4dccb); border-radius:10px;
  box-shadow:0 18px 44px rgba(50,42,26,.16);
  font:13px/1.7 "Segoe UI","Microsoft YaHei",sans-serif; color:#3a352c;
  opacity:0; transform:translateY(8px); pointer-events:none;
  transition:transform .18s ease;
}
.qa-panel.on{opacity:1; transform:none; pointer-events:auto}
.qa-head{display:flex; align-items:center; gap:10px; padding:11px 12px 10px; border-bottom:1px solid #ece4d4}
.qa-head h4{margin:0; font-size:14px; color:#1f3a5f; letter-spacing:.06em; font-weight:600}
.qa-head .x{
  margin-left:auto; border:none; background:none; cursor:pointer;
  color:#9c9484; font-size:18px; line-height:1; padding:2px 4px; border-radius:4px;
}
.qa-head .x:hover{background:#f2ece0; color:#7a3a30}
.qa-in{padding:10px 12px 6px}
.qa-in input{
  width:100%; box-sizing:border-box; padding:8px 11px; font-size:13.5px;
  border:1px solid #ddd3bf; border-radius:6px; background:#fff; color:#2f2a22;
  outline:none; font-family:inherit;
}
.qa-in input:focus{border-color:#1f3a5f; box-shadow:0 0 0 3px rgba(31,58,95,.08)}
.qa-tip{padding:0 12px 6px; font-size:11.5px; color:#a89877}
.qa-list{overflow:auto; padding:2px 12px 12px; -webkit-overflow-scrolling:touch}
.qa-r{
  display:block; padding:8px 0; border-bottom:1px dotted #eee7d8;
  text-decoration:none; color:inherit;
}
.qa-r:hover{background:#faf6ec; text-decoration:none}
.qa-r .t{font-size:14px; color:#1f3a5f; font-weight:600; line-height:1.5}
.qa-r .s{font-size:11.5px; color:#9c9484; margin-top:1px}
.qa-r .b{font-size:12.5px; color:#5c5648; margin-top:3px; line-height:1.65}
.qa-r mark{background:#fdf0c8; color:#6a4b00; border-radius:2px; padding:0 1px}
.qa-empty{padding:10px 0 4px; color:#8d8577; font-size:12.5px}
.qa-chips{display:flex; flex-wrap:wrap; gap:6px; margin-top:8px}
.qa-chips button{
  font:12px/1 "Segoe UI","Microsoft YaHei",sans-serif; padding:5px 10px;
  border:1px solid #e0d7c4; border-radius:14px; background:#fbf7ee; color:#6b6457; cursor:pointer;
}
.qa-chips button:hover{background:#f2ece0; color:#1f3a5f}
@media (max-width:760px){
  .qa-btn{right:12px; bottom:60px; padding:8px 13px; font-size:12px}
  .qa-panel{right:12px; left:12px; bottom:106px; width:auto; max-height:68vh}
}
@media print{ .qa-btn,.qa-panel{display:none !important} }
`;

  var SUGGEST = ['椭圆焦点弦', '等差数列求和', '洛伦兹力', 'Ksp', '和角公式', '导数单调性'];

  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[\s\u3000]+/g, '')
      .replace(/[，。、；：？！“”‘’（）()【】\[\]…—\-·,.;:?!"'`~]/g, '');
  }

  function tokens(qn) {
    var out = [], seen = {};
    function push(t) { if (t && t.length > 1 && !seen[t]) { seen[t] = 1; out.push(t); } }
    // 拉丁词与数字串
    (qn.match(/[a-z0-9]+/g) || []).forEach(push);
    // 中文二元组
    (qn.match(/[\u4e00-\u9fa5]+/g) || []).forEach(function (run) {
      if (run.length === 1) { push(run); return; }
      for (var i = 0; i < run.length - 1; i++) push(run.slice(i, i + 2));
    });
    return out;
  }

  // 常见说法的别名：提问用词常和条目名不一样，这里补一层召回
  var ALIAS = [
    [/和角|差角|两角和|两角差|和差/, '两角和与差'],
    [/二项式/, '二项式定理'],
    [/正态/, '正态分布'],
    [/洛伦兹|安培力/, '洛伦兹力'],
    [/期望|均值/, '数学期望'],
    [/方差/, '方差'],
    [/奇偶/, '奇偶性'],
    [/单调/, '单调性'],
    [/离心率/, '离心率'],
    [/通项|前n项/, '通项'],
    [/极值|最值/, '极值'],
    [/导数/, '导数'],
  ];

  function aliasBoost(e, q) {
    var n = norm(e.n) + norm(e.s), add = 0;
    for (var i = 0; i < ALIAS.length; i++) {
      if (ALIAS[i][0].test(q) && n.indexOf(norm(ALIAS[i][1])) >= 0) add += 22;
    }
    return add;
  }

  // 索引统计：每个字在多少条目里出现过，用来做 IDF 权重
  var STAT = null;
  function stats() {
    if (STAT) return STAT;
    var df = {}, N = IDX.length;
    for (var i = 0; i < IDX.length; i++) {
      var e = IDX[i], t = norm(e.n) + norm(e.s) + norm(e.b), seen = {};
      for (var k = 0; k < t.length; k++) {
        var c = t.charAt(k);
        if (seen[c]) continue;
        seen[c] = 1;
        df[c] = (df[c] || 0) + 1;
      }
    }
    STAT = { df: df, N: N };
    return STAT;
  }

  function idf(c) {
    var st = stats(), d = st.df[c] || 1;
    return Math.log((st.N + 1) / (d + 0.5));
  }

  function count(hay, needle) {
    var n = 0, i = hay.indexOf(needle);
    while (i >= 0 && n < 4) { n++; i = hay.indexOf(needle, i + needle.length); }
    return n;
  }

  function score(e, qn, tk) {
    var n = norm(e.n), s = norm(e.s), b = norm(e.b), sc = 0, i, t, hitInName = 0;
    // 整串命中
    if (n.indexOf(qn) >= 0) sc += 45;
    if (s.indexOf(qn) >= 0) sc += 14;
    if (b.indexOf(qn) >= 0) sc += 12;
    // 二元组：名字 > 小节 > 正文，正文按出现次数
    for (i = 0; i < tk.length; i++) {
      t = tk[i];
      if (n.indexOf(t) >= 0) { sc += 9; hitInName++; }
      if (s.indexOf(t) >= 0) sc += 4;
      sc += 2 * count(b, t);
    }
    // 单字 IDF：名字里出现权重高，正文里出现权重低
    for (i = 0; i < qn.length; i++) {
      var c = qn.charAt(i);
      if (!/[\u4e00-\u9fa5]/.test(c)) continue;
      var w = idf(c);
      if (n.indexOf(c) >= 0) sc += w * 2.2;
      else if (b.indexOf(c) >= 0) sc += w * 0.7;
    }
    if (tk.length && hitInName / tk.length >= 0.7) sc += 18;
    // 概括性条目降权
    if (/本章题型总览|速查|目录/.test(e.n)) sc *= 0.6;
    return sc + aliasBoost(e, qn);
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function snippet(body, qn, tk) {
    var b = body || '', low = b.toLowerCase();
    var keys = [qn].concat(tk), at = -1, hit = '';
    for (var i = 0; i < keys.length; i++) {
      if (!keys[i]) continue;
      var k = low.indexOf(keys[i]);
      if (k >= 0 && (at < 0 || k < at)) { at = k; hit = keys[i]; }
    }
    if (at < 0) return esc(b.length > 90 ? b.slice(0, 90) + '…' : b);
    var start = Math.max(0, at - 30), end = Math.min(b.length, at + 70);
    var pre = start > 0 ? '…' : '', post = end < b.length ? '…' : '';
    var seg = esc(b.slice(start, end));
    if (hit) {
      var re = new RegExp(esc(hit).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      seg = seg.replace(re, function (m) { return '<mark>' + m + '</mark>'; });
    }
    return pre + seg + post;
  }

  function query(q) {
    if (!IDX) return [];
    var qn = norm(q)
      .replace(/怎么算|怎么求|怎么判断|怎么用|如何|为什么|是什么|的|吗|呢|？|\?/g, '');
    if (!qn) qn = norm(q);
    if (!qn) return [];
    var tk = tokens(qn), res = [];
    for (var i = 0; i < IDX.length; i++) {
      var e = IDX[i], sc = score(e, qn, tk);
      if (sc >= 8) res.push([sc, e]);
    }
    res.sort(function (a, b) { return b[0] - a[0]; });
    return res.slice(0, 8).map(function (x) { return x[1]; });
  }

  function loadIndex(cb) {
    if (IDX) { cb(); return; }
    STAT = null;
    callbacks.push(cb);
    if (loading) return;
    loading = true;
    var s = document.createElement('script');
    s.src = 'assets/qa-index.js';
    s.onload = function () {
      IDX = window.QA_IDX || [];
      loading = false;
      try { var tip = document.querySelector('.qa-tip'); if (tip) tip.textContent = '答案来自本站 ' + IDX.length + ' 条整理，不联网、不生成新内容'; } catch (e) {}
      callbacks.splice(0).forEach(function (f) { f(); });
    };
    s.onerror = function () {
      loading = false;
      callbacks.splice(0).forEach(function (f) { f('fail'); });
    };
    document.head.appendChild(s);
  }

  function build() {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    var btn = document.createElement('button');
    btn.className = 'qa-btn';
    btn.type = 'button';
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span class="ic"></span><span class="lbl">问一问</span>';

    var panel = document.createElement('div');
    panel.className = 'qa-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '站内问答');
    panel.innerHTML =
      '<div class="qa-head"><h4>站内问答</h4>' +
      '<button class="x" type="button" aria-label="关闭">×</button></div>' +
      '<div class="qa-in"><input type="search" placeholder="问：椭圆焦点弦怎么算？" autocomplete="off"></div>' +
      '<div class="qa-tip">答案来自本站整理，不联网、不生成新内容</div>' +
      '<div class="qa-list"></div>';

    document.body.appendChild(btn);
    document.body.appendChild(panel);

    var input = panel.querySelector('input');
    var list = panel.querySelector('.qa-list');
    var timer = null;

    function renderEmpty(msg) {
      list.innerHTML = '<div class="qa-empty">' + msg + '</div>' +
        '<div class="qa-chips">' + SUGGEST.map(function (s) {
          return '<button type="button">' + s + '</button>';
        }).join('') + '</div>';
      [].forEach.call(list.querySelectorAll('.qa-chips button'), function (b) {
        b.addEventListener('click', function () {
          input.value = b.textContent;
          run();
        });
      });
    }

    function run() {
      var q = input.value.trim();
      if (!q) { renderEmpty('试试这些：'); return; }
      list.innerHTML = '<div class="qa-empty">查找中…</div>';
      loadIndex(function (err) {
        if (err || !IDX) { list.innerHTML = '<div class="qa-empty">索引没载入成功，刷新页面再试。</div>'; return; }
        var hits = query(q);
        if (!hits.length) { renderEmpty('没有直接对上的条目，换个说法，或看看：'); return; }
        var qn = norm(q), tk = tokens(qn);
        list.innerHTML = hits.map(function (e) {
          return '<a class="qa-r" href="' + e.u + '">' +
            '<div class="t">' + esc(e.n) + '</div>' +
            '<div class="s">' + esc(e.s) + '</div>' +
            '<div class="b">' + snippet(e.b, qn, tk) + '</div></a>';
        }).join('');
      });
    }

    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(run, 220);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { clearTimeout(timer); run(); }
    });

    function open(v) {
      panel.classList.toggle('on', v);
      btn.setAttribute('aria-expanded', v ? 'true' : 'false');
      if (v) {
        loadIndex(function () {});
        setTimeout(function () { input.focus(); }, 60);
      }
    }

    btn.addEventListener('click', function () { open(!panel.classList.contains('on')); });
    panel.querySelector('.x').addEventListener('click', function () { open(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') open(false);
    });

    renderEmpty('试试这些：');

    // 调试/自测用
    window.QA = {
      query: query,
      rank: function (q) {
        if (!IDX) return [];
        var qn = norm(q).replace(/怎么算|怎么求|怎么判断|怎么用|如何|为什么|是什么|的|吗|呢|？|\?/g, '');
        if (!qn) qn = norm(q);
        var tk = tokens(qn), out = [];
        for (var i = 0; i < IDX.length; i++) {
          var sc = score(IDX[i], qn, tk);
          if (sc >= 8) out.push([Math.round(sc), IDX[i].n, IDX[i].u]);
        }
        out.sort(function (a, b) { return b[0] - a[0]; });
        return out.slice(0, 10);
      },
      ready: function () { return !!IDX; },
      load: function (cb) { loadIndex(cb); }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
