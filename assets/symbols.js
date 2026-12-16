/* 记号速查：桌面端为右侧固定栏（不折叠），窄屏为底部可收起面板。
   本章记号来自构建生成的 assets/notation-index.js；另附全站通用符号与图形约定。 */
(function () {
  'use strict';
  if (window.__symWidget) return;
  window.__symWidget = true;

  var CSS = `
.notation-rail{
  background:#fffdf8; color:#3a352c;
  font:12.5px/1.65 "Segoe UI","Microsoft YaHei",system-ui,sans-serif;
  border:1px solid #e4dccb; box-shadow:0 10px 28px rgba(50,42,26,.10);
}
.notation-handle{
  display:flex; align-items:center; gap:8px; width:100%; box-sizing:border-box;
  padding:10px 12px; border:none; background:none; color:#1f3a5f;
  font:600 13px/1.4 "Segoe UI","Microsoft YaHei",sans-serif; text-align:left;
}
.notation-handle .nt-title{letter-spacing:.06em}
.notation-handle .nt-sub{font-weight:400; color:#9c9484; font-size:11.5px; margin-left:auto}
.notation-handle .nt-arrow{color:#9c9484; font-size:11px; transition:transform .15s}
.notation-rail.open .notation-handle .nt-arrow{transform:rotate(180deg)}
.notation-body{overflow:auto; -webkit-overflow-scrolling:touch; padding:2px 12px 12px}
.nt-filter{
  width:100%; box-sizing:border-box; margin:2px 0 8px; padding:5px 8px;
  border:1px solid #e2d9c7; border-radius:6px; background:#fff; color:#3a352c;
  font:12px/1.4 inherit; outline:none;
}
.nt-filter:focus{border-color:#1f3a5f}
.nt-h{margin:10px 0 4px; font-size:11px; letter-spacing:.12em; color:#8a6a1f; font-weight:600}
.nt-list{margin:0; padding:0; list-style:none}
.nt-item{display:flex; flex-direction:column; gap:1px; padding:5px 0; border-bottom:1px dotted #eee7d8}
.nt-item:last-child{border-bottom:none}
.nt-sym{color:#1f3a5f; font-size:13px; overflow-x:auto; overflow-y:hidden}
.nt-sym .katex{font-size:1.05em; white-space:nowrap}
.nt-read{color:#4a463d}
.nt-read b{font-weight:600; color:#3a352c}
.nt-ul{margin:0; padding:0; list-style:none}
.nt-ul li{display:flex; gap:8px; padding:2px 0; color:#4a463d; align-items:baseline}
.nt-ul i{flex:0 0 16px; width:16px; height:9px; position:relative; top:1px}
.nt-ul i.dot{height:7px; width:7px; margin-top:2px; border-radius:50%; background:#2a3a4d}
.nt-ul i.ring{height:7px; width:7px; margin-top:2px; border-radius:50%; border:2px solid #2a3a4d; background:#fff}
.nt-ul i.line{height:2px; margin-top:4px; background:#1f4e8c; border-radius:1px}
.nt-ul i.dash{height:0; margin-top:5px; border-top:2px dashed #8a97a8}
.nt-ul i.faint{height:2px; margin-top:4px; background:#c9d2de; border-radius:1px}

@media (min-width:1180px){
  body.has-rail .wrap{max-width:min(940px, calc(100vw - 280px)); margin-left:max(16px, calc((100vw - 260px - 940px) / 2)); margin-right:auto}
  body.has-rail .qa-btn{bottom:18px !important}
  .notation-rail{
    position:fixed; right:14px; top:86px; width:228px; bottom:64px; z-index:70;
    border-radius:14px; display:flex; flex-direction:column;
  }
  .notation-handle{cursor:default; pointer-events:none; border-bottom:1px solid #ece4d4; padding:11px 12px 9px}
  .notation-handle .nt-arrow{display:none}
  .notation-body{display:block; flex:1; min-height:0}
  .nt-filter{margin-top:8px}
}
@media (max-width:1179px){
  body.has-rail{padding-bottom:48px}
  .notation-rail{
    position:fixed; left:0; right:0; bottom:0; z-index:86; max-height:72vh;
    border-radius:14px 14px 0 0; border-bottom:none;
    box-shadow:0 -8px 26px rgba(50,42,26,.14);
  }
  .notation-handle{cursor:pointer; padding:0 14px; height:42px}
  .notation-handle .nt-sub{display:none}
  .notation-body{display:none; max-height:58vh; padding:0 14px 14px; border-top:1px solid #ece4d4}
  .notation-rail.open .notation-body{display:block}
  .notation-rail .nt-filter{display:block; margin-top:10px}
  .nav-btn{bottom:64px !important}
  .guide-btn{bottom:116px !important}
  .assoc-btn{bottom:166px !important}
  .qa-btn{bottom:64px !important}
}
@media print{
  .notation-rail{display:none !important}
  body.has-rail{padding-right:0 !important; padding-bottom:0 !important}
}
`;

  var ROWS = [
    ['\\in\\ /\\ \\notin', '∈ / ∉', '属于 / 不属于，如 x ∈ A'],
    ['\\subseteq\\ /\\ \\subset', '⊆ / ⊂', '子集 / 真子集（A ⊆ B 表示 A 的元素都在 B 里）'],
    ['\\cup\\ /\\ \\cap', '∪ / ∩', '并集 / 交集'],
    ['\\complement A', '∁A', 'A 在全集中的补集'],
    ['\\varnothing', '∅', '空集'],
    ['\\Rightarrow', '⇒', '推出（左边成立必有右边）'],
    ['\\Leftrightarrow', '⇔', '等价，两边互相推出'],
    ['\\forall\\ /\\ \\exists', '∀ / ∃', '对任意 / 存在'],
    ['\\because\\ /\\ \\therefore', '∵ / ∴', '因为 / 所以'],
    ['\\parallel\\ /\\ \\perp', '∥ / ⊥', '平行 / 垂直'],
    ['\\angle\\ /\\ \\triangle', '∠ / △', '角 / 三角形'],
    ['\\sum\\ /\\ \\prod', 'Σ / ∏', '求和 / 求积'],
    ['\\int', '∫', '积分号'],
    ['\\lim_{x\\to a}', 'lim', '极限：x 趋于 a 时函数的趋向值'],
    ['\\Delta', 'Δ', '判别式 b²−4ac；物理里表示“变化量”'],
    ['\\infty\\ /\\ \\to', '∞ / →', '无穷 / 趋于'],
    ['\\approx\\ /\\ \\neq\\ /\\ \\geq\\ /\\ \\leq', '≈ / ≠ / ≥ / ≤', '约等于 / 不等于 / 不小于 / 不大于'],
    ['\\pm', '±', '正负两种情况'],
    ['\\sqrt{\\ }\\ /\\ \\pi', '√ / π', '根号 / 圆周率'],
    ["f'(x)", 'f′(x)', '导数；Δx 是自变量增量'],
    ['\\alpha\\ \\beta\\ \\theta\\ \\varphi\\ \\omega', 'α β θ φ ω', '角或参数，常见于三角函数与解析几何']
  ];
  var CONV = [
    ['dot', '实心点：图里的定点——焦点、顶点、垂足、已知点'],
    ['ring', '空心圈：会动的点，看它是怎么走的'],
    ['line', '实线：图形本身（函数曲线、直线、向量）'],
    ['dash', '灰色虚线：辅助线——渐近线、对称轴、准线、投影、对照线'],
    ['faint', '浅色曲线：参数的极端位置，用来和当前位置对照'],
    ['', '同一张图里颜色只区分对象，颜色本身没有固定含义']
  ];

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function build() {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    document.body.classList.add('has-rail');

    var here = (location.pathname.split('/').pop() || 'index.html');
    var m = here.match(/^(ch|ph|ce|jp|gd)\d+/);
    var stem = m ? m[0] : '';
    var chapterRows = (window.NOTATION && stem && window.NOTATION[stem]) || [];
    var useTex = !!(window.katex && window.katex.renderToString);

    var html = '';
    html += '<div class="notation-handle"><span class="nt-title">记号速查</span>' +
            '<span class="nt-sub">' + (chapterRows.length ? ('本章 ' + chapterRows.length + ' 条') : '常用符号') + '</span>' +
            '<span class="nt-arrow">▲</span></div>';
    html += '<div class="notation-body">';
    html += '<input class="nt-filter" type="search" placeholder="筛选符号或含义…" autocomplete="off">';
    if (chapterRows.length) {
      html += '<div class="nt-h">本章记号</div><ul class="nt-list">';
      chapterRows.forEach(function (r) {
        html += '<li class="nt-item" data-search="' + esc((r.tex || '') + ' ' + (r.read || '') + ' ' + (r.meaning || '')) + '">' +
                '<span class="nt-sym" data-tex="' + esc(r.tex || '') + '"></span>' +
                '<span class="nt-read"><b>' + esc(r.read || '') + '</b>' + (r.meaning ? ' · ' + esc(r.meaning) : '') + '</span></li>';
      });
      html += '</ul>';
    }
    html += '<div class="nt-h">常用符号</div><ul class="nt-list">';
    ROWS.forEach(function (r) {
      html += '<li class="nt-item" data-search="' + esc(r[0] + ' ' + r[1] + ' ' + r[2]) + '">' +
              '<span class="nt-sym" data-tex="' + esc(r[0]) + '"><span>' + esc(r[1]) + '</span></span>' +
              '<span class="nt-read">' + esc(r[2]) + '</span></li>';
    });
    html += '</ul>';
    html += '<div class="nt-h">图形约定</div><ul class="nt-ul">';
    CONV.forEach(function (c) {
      html += '<li><i class="' + c[0] + '"></i><span>' + esc(c[1]) + '</span></li>';
    });
    html += '</ul>';
    html += '<div class="nt-h">读法说明</div>' +
            '<p style="margin:0;color:#6b6457">公式里的 <i>i</i>、<i>e</i> 等字母按教材惯例为虚数单位与自然常数；' +
            '右上角 ′ 表示导数，带横线的字母（如 <i>z̄</i>）表示共轭。正文首次出现处都有说明。</p>';
    html += '</div>';

    var rail = document.createElement('aside');
    rail.className = 'notation-rail';
    rail.setAttribute('aria-label', '记号速查');
    rail.innerHTML = html;
    document.body.appendChild(rail);

    if (useTex) {
      rail.querySelectorAll('.nt-sym[data-tex]').forEach(function (el) {
        var src = el.getAttribute('data-tex');
        if (!src) return;
        try {
          el.innerHTML = window.katex.renderToString(src, { throwOnError: false, displayMode: false });
        } catch (e) { /* 保留纯文本 */ }
      });
    }

    var filter = rail.querySelector('.nt-filter');
    filter.addEventListener('input', function () {
      var q = filter.value.trim().toLowerCase();
      [].forEach.call(rail.querySelectorAll('.nt-item'), function (li) {
        var hay = (li.getAttribute('data-search') || li.textContent || '').toLowerCase();
        li.style.display = (!q || hay.indexOf(q) >= 0) ? '' : 'none';
      });
    });

    var handle = rail.querySelector('.notation-handle');
    var narrow = window.matchMedia('(max-width:1179px)');
    handle.addEventListener('click', function () {
      if (narrow.matches) {
        rail.classList.toggle('open');
        if (rail.classList.contains('open')) {
          // 展开时把筛选框曝光在可视区域内
          rail.scrollTop = 0;
        }
      }
    });
    // 窄屏：向下滚动时自动收起面板
    var lastY = window.scrollY || 0;
    window.addEventListener('scroll', function () {
      if (!narrow.matches) { lastY = window.scrollY || 0; return; }
      var y = window.scrollY || 0;
      if (rail.classList.contains('open') && y > lastY + 24) {
        rail.classList.remove('open');
      }
      lastY = y;
    }, { passive: true });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && narrow.matches) rail.classList.remove('open');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
