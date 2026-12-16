/* 左侧目录：当前科目置顶并展开，其他科目折叠；当前章的小节展开。
   数据来自 assets/nav-index.js（科目 → 章 → 小节页）。 */
(function () {
  'use strict';
  if (window.__navWidget) return;
  window.__navWidget = true;

  var CSS = `
.nav-btn{
  position:fixed; left:18px; bottom:18px; z-index:80;
  width:44px; height:44px; border-radius:50%;
  border:1px solid #d9cfba; background:#fffdf8; color:#5c5240; cursor:pointer;
  display:flex; align-items:center; justify-content:center;
  box-shadow:0 6px 18px rgba(60,50,30,.10); transition:background .15s, color .15s;
}
.nav-btn:hover{background:#f6f1e4; color:#1f3a5f}
.nav-btn span{display:block; width:16px; height:2px; background:currentColor; border-radius:1px;
  box-shadow:0 -5px 0 currentColor, 0 5px 0 currentColor}
.nav-btn[aria-expanded="true"]{background:#1f3a5f; border-color:#1f3a5f; color:#fff}

.nav-mask{position:fixed; inset:0; z-index:90; background:rgba(30,26,18,.32);
  opacity:0; pointer-events:none; transition:opacity .18s}
.nav-mask.on{opacity:1; pointer-events:auto}

.nav-drawer{
  position:fixed; left:0; top:0; bottom:0; z-index:91;
  width:min(330px, 88vw); background:#fffdf8; border-right:1px solid #e4dccb;
  box-shadow:12px 0 30px rgba(50,42,26,.12);
  transform:translateX(-102%); transition:transform .2s ease;
  display:flex; flex-direction:column;
  font:13px/1.6 "Segoe UI","Microsoft YaHei",sans-serif; color:#3a352c;
}
.nav-drawer.on{transform:none}
.nav-drawer .hd{
  display:flex; align-items:center; gap:8px; padding:14px 14px 10px; border-bottom:1px solid #ece4d4;
}
.nav-drawer .hd b{font-size:14px; color:#1f3a5f; letter-spacing:.06em}
.nav-drawer .hd .x{margin-left:auto; border:none; background:none; cursor:pointer;
  color:#9c9484; font-size:18px; line-height:1; padding:2px 6px; border-radius:4px}
.nav-drawer .hd .x:hover{background:#f2ece0; color:#7a3a30}
.nav-body{flex:1; overflow:auto; -webkit-overflow-scrolling:touch; padding:4px 0 18px}
.nav-grp-wrap{border-bottom:1px solid #f0e9db}
.nav-grp-btn{
  width:100%; border:none; background:none; cursor:pointer; text-align:left;
  display:flex; align-items:center; gap:8px;
  padding:11px 14px 8px; font-size:12px; letter-spacing:.12em; color:#8a6a1f; font-weight:600;
}
.nav-grp-btn:hover{background:#faf6ec}
.nav-grp-btn .arr{display:inline-block; width:10px; transition:transform .15s; font-size:10px; color:#b2a474}
.nav-grp-wrap.open .nav-grp-btn .arr{transform:rotate(90deg)}
.nav-grp-body{display:none; padding-bottom:4px}
.nav-grp-wrap.open .nav-grp-body{display:block}
.nav-a{display:block; padding:6px 14px 6px 22px; color:#3a352c; text-decoration:none; border-left:2px solid transparent}
.nav-a:hover{background:#f7f2e7; text-decoration:none; color:#1f3a5f}
.nav-a.on{background:#f3eee0; border-left-color:#1f3a5f; color:#1f3a5f; font-weight:600}
.nav-secs{display:none; padding:0 0 5px}
.nav-secs.on{display:block}
.nav-sec{display:block; padding:4px 14px 4px 38px; color:#6b6457; font-size:12.5px; text-decoration:none; border-left:2px solid transparent}
.nav-sec:hover{color:#1f3a5f; text-decoration:none; background:#faf6ec}
.nav-sec.on{color:#b03a2e; font-weight:600; border-left-color:#b03a2e; background:#fbf4ef}
.nav-foot{padding:8px 14px; border-top:1px solid #ece4d4; display:flex; gap:12px; flex-wrap:wrap}
.nav-foot a{color:#6b6457; font-size:12.5px}
.nav-empty{padding:16px 14px; color:#9c9484; font-size:12.5px}
@media (max-width:760px){
  .nav-btn{left:12px; bottom:62px; width:40px; height:40px}
}
@media print{ .nav-btn,.nav-drawer,.nav-mask{display:none !important} }
`;

  function subjectOf(file) {
    var f = (file || '').toLowerCase();
    if (f.indexOf('ch') === 0 || f === 'math.html') return '数学';
    if (f.indexOf('ph') === 0 || f === 'physics.html') return '物理';
    if (f.indexOf('ce') === 0 || f === 'chemistry.html') return '化学';
    if (f.indexOf('jp') === 0 || f === 'japanese.html') return '日语';
    if (f.indexOf('gd') === 0 || f === 'geography.html') return '地理';
    if (f === 'chinese.html') return '语文';
    if (f === 'english.html') return '英语';
    if (f === 'biology.html') return '生物';
    return '';
  }

  function build() {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    var btn = document.createElement('button');
    btn.className = 'nav-btn';
    btn.type = 'button';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', '目录');
    btn.innerHTML = '<span></span>';

    var mask = document.createElement('div');
    mask.className = 'nav-mask';

    var drawer = document.createElement('div');
    drawer.className = 'nav-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-label', '目录');
    drawer.innerHTML = '<div class="hd"><b>目录</b><button class="x" type="button" aria-label="关闭">×</button></div>' +
      '<div class="nav-body"></div>' +
      '<div class="nav-foot"><a href="index.html">首页</a><a href="search.html">全站搜索</a>' +
      '<a href="review.html">总复习</a><a href="comp.html">综合题</a><a href="hard.html">压轴题</a></div>';

    document.body.appendChild(btn);
    document.body.appendChild(mask);
    document.body.appendChild(drawer);

    var body = drawer.querySelector('.nav-body');
    var here = location.pathname.split('/').pop() || 'index.html';
    var parent = here.replace(/-s\d+\.html$/, '.html').replace(/-full\.html$/, '.html');
    var hereSubj = subjectOf(here);

    function render(data) {
      if (!data || !data.length) { body.innerHTML = '<div class="nav-empty">目录暂无内容。</div>'; return; }
      var curIdx = -1;
      data.forEach(function (g, i) { if (g.g === hereSubj) curIdx = i; });
      var order = [];
      if (curIdx >= 0) { order.push(data[curIdx]); }
      data.forEach(function (g, i) { if (i !== curIdx) order.push(g); });

      var html = '';
      order.forEach(function (g) {
        var isCurSubj = g.g === hereSubj;
        var open = isCurSubj;
        html += '<div class="nav-grp-wrap' + (open ? ' open' : '') + '" data-grp="' + g.g + '">';
        html += '<button type="button" class="nav-grp-btn"><span class="arr">▸</span>' + g.g +
          (isCurSubj ? ' <span style="color:#b03a2e;letter-spacing:0">本次</span>' : '') + '</button>';
        html += '<div class="nav-grp-body">';
        (g.pages || []).forEach(function (p) {
          var chapterCur = (p.u === here || p.u === parent || (here.indexOf(p.u.replace('.html', '-')) === 0));
          html += '<a class="nav-a' + (chapterCur ? ' on' : '') + '" href="' + p.u + '">' + p.t + '</a>';
          if (p.secs && p.secs.length) {
            var secOpen = isCurSubj && chapterCur;
            // 小节链接既可能是独立页（ch01-s1.html），也可能是页内锚点（jp05.html#s1）
            html += '<div class="nav-secs' + (secOpen ? ' on' : '') + '">';
            p.secs.forEach(function (s) {
              var href = s.u;
              var secCur = (href === here) ||
                (href.indexOf(here + '#') === 0);
              html += '<a class="nav-sec' + (secCur ? ' on' : '') + '" href="' + href + '">' + s.t + '</a>';
            });
            html += '</div>';
          }
        });
        html += '</div></div>';
      });
      body.innerHTML = html;

      [].forEach.call(body.querySelectorAll('.nav-grp-btn'), function (b) {
        b.addEventListener('click', function () {
          var wrap = b.parentNode;
          wrap.classList.toggle('open');
        });
      });
      // 当前科目内、非当前章的小节，鼠标悬停预览展开
      [].forEach.call(body.querySelectorAll('.nav-a'), function (a) {
        a.addEventListener('mouseenter', function () {
          var s = a.nextElementSibling;
          if (s && s.classList.contains('nav-secs') && !s.classList.contains('on')) s.classList.add('on');
        });
        a.addEventListener('mouseleave', function () {
          var s = a.nextElementSibling;
          if (s && s.classList.contains('nav-secs') && !a.classList.contains('on')) s.classList.remove('on');
        });
      });
    }

    function open(v) {
      drawer.classList.toggle('on', v);
      mask.classList.toggle('on', v);
      btn.setAttribute('aria-expanded', v ? 'true' : 'false');
      document.documentElement.style.overflow = v ? 'hidden' : '';
      if (v && !body.innerHTML && !window.NAV) {
        var s = document.createElement('script');
        s.src = 'assets/nav-index.js';
        s.onload = function () { render(window.NAV || []); };
        s.onerror = function () { body.innerHTML = '<div class="nav-empty">目录载入失败</div>'; };
        document.head.appendChild(s);
      } else if (v && !body.innerHTML) {
        render(window.NAV || []);
      }
    }

    btn.addEventListener('click', function () { open(!drawer.classList.contains('on')); });
    mask.addEventListener('click', function () { open(false); });
    drawer.querySelector('.x').addEventListener('click', function () { open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') open(false); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
