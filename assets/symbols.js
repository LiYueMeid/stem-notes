/* 记号速查：桌面端为右侧固定栏（不折叠），窄屏为底部可收起面板。
   本章记号来自构建生成的 assets/notation-index.js；另附全站通用符号与图形约定。 */
(function () {
  'use strict';
  if (window.__symWidget) return;
  window.__symWidget = true;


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
