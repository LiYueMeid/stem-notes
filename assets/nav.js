/* 侧栏：隐藏式菜单 + 本页目录
   数据来自构建时生成的 assets/nav-index.js（科目 → 章 → 小节）。
   点左下角按钮展开，Esc 或点遮罩关闭；当前页自动展开并高亮。 */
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
  width:min(320px, 86vw); background:#fffdf8; border-right:1px solid #e4dccb;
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
.nav-body{flex:1; overflow:auto; -webkit-overflow-scrolling:touch; padding:6px 0 18px}
.nav-grp{padding:10px 14px 4px; font-size:11.5px; letter-spacing:.14em; color:#a89877}
.nav-a{display:block; padding:6px 14px; color:#3a352c; text-decoration:none; border-left:2px solid transparent}
.nav-a:hover{background:#f7f2e7; text-decoration:none; color:#1f3a5f}
.nav-a.on{background:#f3eee0; border-left-color:#1f3a5f; color:#1f3a5f; font-weight:600}
.nav-secs{display:none; padding:0 0 6px}
.nav-secs.on{display:block}
.nav-sec{display:block; padding:4px 14px 4px 30px; color:#6b6457; font-size:12.5px; text-decoration:none}
.nav-sec:hover{color:#1f3a5f; text-decoration:none; background:#faf6ec}
.nav-sec.on{color:#b03a2e; font-weight:600}
.nav-foot{padding:8px 14px; border-top:1px solid #ece4d4; display:flex; gap:12px; flex-wrap:wrap}
.nav-foot a{color:#6b6457; font-size:12.5px}
@media (max-width:760px){
  .nav-btn{left:12px; bottom:12px; width:40px; height:40px}
}
@media print{ .nav-btn,.nav-drawer,.nav-mask{display:none !important} }
`;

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

    function render(data) {
      var html = '';
      data.forEach(function (g) {
        html += '<div class="nav-grp">' + g.g + '</div>';
        g.pages.forEach(function (p) {
          var cur = p.u === here;
          html += '<a class="nav-a' + (cur ? ' on' : '') + '" href="' + p.u + '">' + p.t + '</a>';
          if (cur && p.secs && p.secs.length) {
            html += '<div class="nav-secs on">';
            p.secs.forEach(function (s) {
              html += '<a class="nav-sec" href="' + s.u + '">' + s.t + '</a>';
            });
            html += '</div>';
          } else if (p.secs && p.secs.length) {
            html += '<div class="nav-secs">';
            p.secs.forEach(function (s) {
              html += '<a class="nav-sec" href="' + p.u + s.u + '">' + s.t + '</a>';
            });
            html += '</div>';
          }
        });
      });
      body.innerHTML = html;
      // 悬停时展开该章小节
      [].forEach.call(body.querySelectorAll('.nav-a'), function (a) {
        a.addEventListener('mouseenter', function () {
          var s = a.nextElementSibling;
          if (s && s.classList.contains('nav-secs')) s.classList.add('on');
        });
      });
      // 当前小节高亮
      var secs = [].slice.call(document.querySelectorAll('h3.sec[id]'));
      if (secs.length) {
        var onScroll = function () {
          var y = window.scrollY + 120, cur = null;
          secs.forEach(function (h) { if (h.getBoundingClientRect().top + window.scrollY <= y) cur = h.id; });
          [].forEach.call(body.querySelectorAll('.nav-sec'), function (a) {
            a.classList.toggle('on', cur && a.getAttribute('href').slice(-cur.length - 1) === '#' + cur);
          });
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
      }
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
        s.onerror = function () { body.innerHTML = '<div class="nav-grp">目录载入失败</div>'; };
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
