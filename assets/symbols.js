/* 符号说明 · 侧栏小挂件
   全站只在 </body> 前引用这一个脚本，样式与节点都由它自己注入。 */
(function () {
  'use strict';
  if (window.__symWidget) return;
  window.__symWidget = true;

  var CSS = `
.sym-btn{
  position:fixed; right:18px; bottom:18px; z-index:80;
  display:inline-flex; align-items:center; gap:6px;
  padding:9px 14px 9px 12px; border:1px solid #d9cfba; border-radius:22px;
  background:#fffdf8; color:#5c5240; font:13px/1 "Segoe UI","Microsoft YaHei",sans-serif;
  cursor:pointer; box-shadow:0 6px 18px rgba(60,50,30,.10);
  transition:background .15s, color .15s, border-color .15s, transform .15s;
}
.sym-btn:hover{background:#f6f1e4; color:#1f3a5f; border-color:#c7b79a}
.sym-btn .ic{
  width:17px; height:17px; border:1.5px solid currentColor; border-radius:4px;
  display:inline-flex; align-items:center; justify-content:center;
  font:11px/1 "Times New Roman",serif; font-style:italic;
}
.sym-btn[aria-expanded="true"]{background:#1f3a5f; border-color:#1f3a5f; color:#fff}

.sym-panel{
  position:fixed; right:18px; bottom:70px; z-index:81;
  width:min(340px, calc(100vw - 36px)); max-height:min(70vh, 620px);
  display:flex; flex-direction:column;
  background:#fffdf8; border:1px solid var(--line, #e4dccb); border-radius:10px;
  box-shadow:0 18px 44px rgba(50,42,26,.16);
  font:13px/1.75 "Segoe UI","Microsoft YaHei",sans-serif; color:#3a352c;
  opacity:0; transform:translateY(8px); pointer-events:none;
  transition:transform .18s ease;
}
.sym-panel.on{opacity:1; transform:none; pointer-events:auto}
.sym-head{
  display:flex; align-items:center; gap:10px; padding:12px 14px 10px;
  border-bottom:1px solid #ece4d4;
}
.sym-head h4{margin:0; font-size:14px; color:#1f3a5f; letter-spacing:.06em; font-weight:600}
.sym-head .x{
  margin-left:auto; border:none; background:none; cursor:pointer;
  color:#9c9484; font-size:18px; line-height:1; padding:2px 4px; border-radius:4px;
}
.sym-head .x:hover{background:#f2ece0; color:#7a3a30}
.sym-body{overflow:auto; padding:6px 14px 16px; -webkit-overflow-scrolling:touch}
.sym-h{
  margin:14px 0 6px; font-size:12px; letter-spacing:.14em; color:#a89877; font-weight:600;
}
.sym-h:first-child{margin-top:8px}
.sym-tb{width:100%; border-collapse:collapse}
.sym-tb td{padding:3px 0; vertical-align:top; border-bottom:1px dotted #eee7d8}
.sym-tb td.s{
  width:72px; white-space:nowrap; vertical-align:middle;
  font-family:"Cambria Math","Segoe UI Symbol","Times New Roman",serif;
  font-size:13.5px; color:#1f3a5f; padding-right:10px;
}
.sym-tb td.s .katex{font-size:13.5px}
.sym-tb td.d{color:#4a463d}
.sym-ul{margin:0; padding:0; list-style:none}
.sym-ul li{display:flex; gap:9px; padding:3px 0; color:#4a463d; align-items:baseline}
.sym-ul i{flex:0 0 18px; width:18px; height:10px; position:relative; top:1px}
.sym-ul i.dot{height:8px; width:8px; margin-top:2px; border-radius:50%; background:#2a3a4d}
.sym-ul i.ring{height:8px; width:8px; margin-top:2px; border-radius:50%; border:2px solid #2a3a4d; background:#fff}
.sym-ul i.line{height:2px; margin-top:4px; background:#1f4e8c; border-radius:1px}
.sym-ul i.dash{
  height:0; margin-top:5px; border-top:2px dashed #8a97a8;
}
.sym-ul i.faint{height:2px; margin-top:4px; background:#c9d2de; border-radius:1px}
@media (max-width:760px){
  .sym-btn{right:12px; bottom:12px; padding:8px 12px; font-size:12px}
  .sym-panel{right:12px; left:12px; bottom:62px; width:auto; max-height:66vh}
}
@media print{ .sym-btn,.sym-panel{display:none !important} }
`;

  // [KaTeX 源码, 无 KaTeX 时的纯文本, 说明]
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

  function build() {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    var btn = document.createElement('button');
    btn.className = 'sym-btn';
    btn.type = 'button';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'symPanel');
    btn.innerHTML = '<span class="ic">i</span><span class="lbl">符号说明</span>';

    var panel = document.createElement('div');
    panel.className = 'sym-panel';
    panel.id = 'symPanel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '符号说明');

    var useTex = !!(window.katex && window.katex.render);
    var rows = ROWS.map(function (r) {
      return '<tr><td class="s"><span data-tex="' + encodeURIComponent(r[0]) + '">' +
             (useTex ? '' : r[1]) + '</span></td><td class="d">' + r[2] + '</td></tr>';
    }).join('');

    var conv = CONV.map(function (c) {
      return '<li><i class="' + c[0] + '"></i><span>' + c[1] + '</span></li>';
    }).join('');

    panel.innerHTML =
      '<div class="sym-head"><h4>符号说明</h4>' +
      '<button class="x" type="button" aria-label="关闭">×</button></div>' +
      '<div class="sym-body">' +
      '<div class="sym-h">记号</div><table class="sym-tb">' + rows + '</table>' +
      '<div class="sym-h">图形约定</div><ul class="sym-ul">' + conv + '</ul>' +
      '<div class="sym-h">读法说明</div>' +
      '<p style="margin:0;color:#6b6457">公式里的 <i>i</i>、<i>e</i> 等字母按教材惯例为虚数单位与自然常数；' +
      '右上角 ′ 表示导数，带横线的字母（如 <i>z̄</i>）表示共轭。凡本表未列的记号，正文首次出现处都有说明。</p>' +
      '</div>';

    document.body.appendChild(btn);
    document.body.appendChild(panel);

    // 有 KaTeX 就用它排版号，字形比系统字体还原得准
    if (useTex) {
      panel.querySelectorAll('.sym-tb td.s span').forEach(function (el) {
        try {
          window.katex.render(decodeURIComponent(el.getAttribute('data-tex')), el,
            { throwOnError: false, displayMode: false });
        } catch (e) { el.textContent = el.getAttribute('data-tex'); }
      });
    }

    function open(v) {
      panel.classList.toggle('on', v);
      btn.setAttribute('aria-expanded', v ? 'true' : 'false');
    }

    btn.addEventListener('click', function () {
      open(!panel.classList.contains('on'));
    });
    panel.querySelector('.x').addEventListener('click', function () { open(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') open(false);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
