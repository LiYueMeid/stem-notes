/* 移动端统一底栏：目录 / 记号 / 问答 / 更多
   只在窄屏显示，桌面端不占用版面；记号面板向下滚动自动收起。
   不拦截浏览器全屏，使用 safe-area 与动态视口高度适配地址栏收起。 */
(function () {
  'use strict';
  if (window.__dockWidget) return;
  window.__dockWidget = true;

  var CSS = `
.m-menu-btn,.m-search-btn{display:none}
.m-search-all{display:none}
.m-dock,.m-more{display:none}

@media (max-width:1179px){
  /* 让页面能铺到刘海/圆角区域，浏览器全屏时不留白 */
  html{-webkit-text-size-adjust:100%}

  body.has-dock{padding-bottom:0}
  body.has-dock .wrap{padding-bottom:calc(78px + env(safe-area-inset-bottom,0px))}
  body.has-dock .bar{
    top:6px; margin:6px 8px 0; border-radius:16px;
    max-width:none;
  }
  body.has-dock .bar .bar-in{
    flex-wrap:nowrap !important; gap:6px !important;
    padding:6px 8px 6px 6px !important; min-height:46px; box-sizing:border-box;
    align-items:center;
  }
  body.has-dock .bar .home{
    font-size:0 !important; letter-spacing:0; flex:none; margin:0 2px 0 0;
    display:flex; align-items:center; white-space:nowrap;
  }
  body.has-dock .bar .home::before{
    content:"数理公式"; font-size:14px; font-weight:700; letter-spacing:.02em;
    color:var(--blue,#1f3a5f);
  }
  body.has-dock .bar .home span{display:none}
  body.has-dock .bar .crumb{
    flex:1 1 auto; min-width:0; max-width:none !important;
    font-size:11.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
  }
  body.has-dock .bar .spacer{display:none}
  body.has-dock .bar .search{
    display:none !important; position:absolute; left:8px; right:8px;
    top:calc(100% + 6px); max-width:none; flex:none; z-index:5;
    padding:9px; margin:0; background:var(--card,#fffdf8);
    border:1px solid var(--line2,#e4dccb); border-radius:14px;
    box-shadow:0 12px 30px rgba(30,24,14,.16);
  }
  body.has-dock .bar.m-search-open .search{display:block !important}
  body.has-dock .bar .search input{
    width:100%; height:38px; box-sizing:border-box; font-size:14px;
  }
  body.has-dock .bar .search svg{display:block}
  body.has-dock .bar .search .m-search-all{
    display:block; margin:7px 3px 1px; text-align:right;
    font-size:12px; color:var(--ink3,#8a8272); text-decoration:none;
  }
  body.has-dock .bar .search .m-search-all:hover{color:var(--blue,#1f3a5f)}
  body.has-dock .bar .chips{display:none !important}
  body.has-dock .bar .bar-in > a[href="search.html"]{display:none !important}
  body.has-dock .bar .theme-btn{width:46px !important; height:26px !important; flex:none}
  body.has-dock .bar .theme-btn .tb-thumb{width:18px !important; height:18px !important}
  body.has-dock [data-theme="dark"] .bar .theme-btn .tb-thumb{transform:translateX(20px) !important}
  body.has-dock .bar .theme-btn svg{width:10px !important; height:10px !important}

  .m-menu-btn,.m-search-btn{
    display:flex; flex:none; align-items:center; justify-content:center;
    width:34px; height:34px; padding:0; border:none; border-radius:50%;
    background:transparent; color:var(--blue,#1f3a5f); cursor:pointer;
    -webkit-tap-highlight-color:transparent;
  }
  .m-menu-btn:active,.m-search-btn:active{background:rgba(31,58,95,.08)}
  .m-menu-btn svg,.m-search-btn svg{
    width:18px; height:18px; stroke:currentColor; fill:none;
    stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round;
  }
  .m-menu-btn{margin-right:1px}
  .m-search-btn{margin-left:2px}

  body.has-dock .page-head{padding:14px 0 12px}
  body.has-dock .page-head h1{font-size:24px; line-height:1.25}
  body.has-dock .page-head .lead{font-size:14.5px; margin-top:10px}
  body.has-dock .secnav{display:none !important}

  /* 底部四格 dock：紧凑一行 */
  body.has-dock .m-dock{
    display:flex; position:fixed; left:0; right:0; bottom:0; z-index:84;
    background:rgba(255,253,248,.94);
    -webkit-backdrop-filter:blur(14px); backdrop-filter:blur(14px);
    border-top:1px solid var(--line2,#e4dccb);
    box-shadow:0 -4px 16px rgba(40,35,25,.07);
    padding-bottom:env(safe-area-inset-bottom,0px);
  }
  [data-theme="dark"] body.has-dock .m-dock{background:rgba(28,27,24,.94)}
  body.has-dock .m-dock button{
    flex:1 1 0; height:46px; padding:4px 0 3px; margin:0; border:none; background:none;
    display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px;
    font:10.5px/1 "Segoe UI","Microsoft YaHei",sans-serif; color:var(--ink3,#8a8272);
    cursor:pointer; -webkit-tap-highlight-color:transparent;
  }
  body.has-dock .m-dock button .dic{height:18px; display:flex; align-items:center; justify-content:center}
  body.has-dock .m-dock button svg{
    width:18px; height:18px; stroke:currentColor; fill:none;
    stroke-width:1.7; stroke-linecap:round; stroke-linejoin:round;
  }
  body.has-dock .m-dock button .sig{font:16px/1 Georgia,"Times New Roman",serif}
  body.has-dock .m-dock button.on{color:var(--blue,#1f3a5f)}

  body.has-dock .m-more{
    display:none; position:fixed; left:8px; right:8px;
    bottom:calc(54px + env(safe-area-inset-bottom,0px)); z-index:87;
    padding:6px; background:var(--card,#fffdf8);
    border:1px solid var(--line2,#e4dccb); border-radius:16px;
    box-shadow:0 12px 32px rgba(30,24,14,.18);
    font:13px/1.4 "Segoe UI","Microsoft YaHei",sans-serif;
  }
  body.has-dock .m-more.on{display:block}
  body.has-dock .m-more button, body.has-dock .m-more a{
    display:flex; align-items:center; width:100%; box-sizing:border-box;
    padding:11px 12px; border:none; border-radius:10px; background:none;
    color:var(--ink,#3a352c); font:inherit; text-align:left; text-decoration:none; cursor:pointer;
  }
  body.has-dock .m-more button:active, body.has-dock .m-more a:active{background:rgba(31,58,95,.06)}
  body.has-dock .m-more .mi-s{margin-left:auto; font-size:11.5px; color:var(--ink3,#8a8272)}

  /* 独立悬浮按钮全部收进 dock；面板改为底部抽屉 */
  body.has-dock .nav-btn,
  body.has-dock .qa-btn,
  body.has-dock .guide-btn,
  body.has-dock .assoc-btn{display:none !important}

  body.has-dock .qa-panel{
    left:8px !important; right:8px !important; width:auto !important;
    bottom:calc(54px + env(safe-area-inset-bottom,0px)) !important;
    max-height:64vh !important; max-height:64dvh !important;
    border-radius:16px !important; z-index:87 !important;
  }
  body.has-dock .assoc-panel{
    left:8px !important; right:8px !important; width:auto !important;
    bottom:calc(54px + env(safe-area-inset-bottom,0px)) !important;
    max-height:60vh; max-height:60dvh; border-radius:16px !important;
    z-index:88 !important;
  }
  body.has-dock .assoc-panel.on{transform:none}

  /* 长公式与宽表在窄屏内部横滑，避免撑大视口 */
  body.has-dock main x-m{display:inline-block; max-width:100%; overflow-x:auto; overflow-y:hidden; vertical-align:middle}
  body.has-dock main x-m .katex{white-space:nowrap}
  body.has-dock .fml{overflow-x:auto; overflow-y:hidden; padding-bottom:4px}
  body.has-dock .calc .cl{overflow-x:auto; overflow-y:hidden}
  body.has-dock .tbl{display:block; max-width:100%; overflow-x:auto; -webkit-overflow-scrolling:touch}
  body.has-dock .tbl tr{display:table-row}
  body.has-dock .tbl th,body.has-dock .tbl td{min-width:0}
  body.has-dock img,body.has-dock svg{max-width:100%}
}
@media print{
  .m-dock,.m-more,.m-menu-btn,.m-search-btn{display:none !important}
}
`;

  function build() {
    if (!document.body) return;
    document.body.classList.add('has-dock');
    var meta = document.querySelector('meta[name="viewport"]');
    if (meta && meta.content.indexOf('viewport-fit') < 0) {
      meta.setAttribute('content', meta.content + ', viewport-fit=cover');
    }
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    var ICON = {
      menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
      search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
      book: '<svg viewBox="0 0 24 24"><path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z"/><path d="M5 20.5V5.5"/></svg>',
      chat: '<svg viewBox="0 0 24 24"><path d="M20 12a7 7 0 0 1-7 7H8l-4 2.5V12a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7z"/></svg>',
      more: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/></svg>'
    };

    // 顶栏：左侧菜单按钮 + 搜索按钮；搜索面板沿用页内 #q
    var bar = document.querySelector('.bar');
    if (bar) {
      var barIn = bar.querySelector('.bar-in') || bar;
      var menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'm-menu-btn';
      menuBtn.setAttribute('aria-label', '打开目录');
      menuBtn.innerHTML = ICON.menu;
      barIn.insertBefore(menuBtn, barIn.firstChild);
      menuBtn.addEventListener('click', function () {
        closeNotation();
        closeMore();
        var b = document.querySelector('.nav-btn');
        if (b) b.click();
      });

      var searchBtn = document.createElement('button');
      searchBtn.type = 'button';
      searchBtn.className = 'm-search-btn';
      searchBtn.setAttribute('aria-label', '搜索');
      searchBtn.innerHTML = ICON.search;
      var themeBtn = barIn.querySelector('.theme-btn');
      if (themeBtn) barIn.insertBefore(searchBtn, themeBtn);
      else barIn.appendChild(searchBtn);
      searchBtn.addEventListener('click', function () {
        closeNotation();
        closeMore();
        var on = bar.classList.toggle('m-search-open');
        searchBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
        if (on) {
          var q = bar.querySelector('.search input');
          if (q) setTimeout(function () { try { q.focus(); } catch (e) {} }, 30);
        }
      });

      var sbox = bar.querySelector('.search');
      if (sbox) {
        if (/\/search\.html$/.test(location.pathname) || location.pathname.split('/').pop() === 'search.html') {
          bar.classList.add('m-search-open');
        }
        if (!sbox.querySelector('.m-search-all')) {
          var all = document.createElement('a');
          all.className = 'm-search-all';
          all.href = 'search.html';
          all.textContent = '全站搜索 →';
          sbox.appendChild(all);
        }
      } else {
        // 没有页内搜索的页面：搜索按钮直接去全站搜索
        searchBtn.addEventListener('click', function () { location.href = 'search.html'; });
      }
    }

    // 底部 dock
    var dock = document.createElement('nav');
    dock.className = 'm-dock';
    dock.setAttribute('aria-label', '快捷操作');
    dock.innerHTML =
      '<button type="button" data-act="nav" aria-label="目录"><span class="dic">' + ICON.book + '</span><span>目录</span></button>' +
      '<button type="button" data-act="note" aria-label="记号" aria-expanded="false"><span class="dic"><span class="sig">∑</span></span><span>记号</span></button>' +
      '<button type="button" data-act="qa" aria-label="问答"><span class="dic">' + ICON.chat + '</span><span>问答</span></button>' +
      '<button type="button" data-act="more" aria-label="更多" aria-expanded="false"><span class="dic">' + ICON.more + '</span><span>更多</span></button>';
    document.body.appendChild(dock);

    var more = document.createElement('div');
    more.className = 'm-more';
    more.innerHTML =
      '<button type="button" data-act="guide"><span>引导模式</span><span class="mi-s">先隐藏解析</span></button>' +
      '<button type="button" data-act="assoc"><span>本页关联</span><span class="mi-s">跨页链接</span></button>' +
      '<a href="search.html"><span>全站搜索</span><span class="mi-s">搜条目与公式</span></a>';
    document.body.appendChild(more);

    var navBtn = dock.querySelector('[data-act="nav"]');
    var noteBtn = dock.querySelector('[data-act="note"]');
    var qaBtn = dock.querySelector('[data-act="qa"]');
    var moreBtn = dock.querySelector('[data-act="more"]');
    var guideItem = more.querySelector('[data-act="guide"]');
    var assocItem = more.querySelector('[data-act="assoc"]');

    function closeMore() {
      more.classList.remove('on');
      moreBtn.classList.remove('on');
      moreBtn.setAttribute('aria-expanded', 'false');
    }
    function closeNotation() {
      var rail = document.querySelector('.notation-rail');
      if (rail) rail.classList.remove('open');
      noteBtn.classList.remove('on');
      noteBtn.setAttribute('aria-expanded', 'false');
    }
    function toggleQa() {
      var b = document.querySelector('.qa-btn');
      if (b) b.click();
    }
    function closeQa() {
      var p = document.querySelector('.qa-panel');
      if (p && p.classList.contains('on')) toggleQa();
    }

    navBtn.addEventListener('click', function () {
      closeNotation(); closeMore();
      var b = document.querySelector('.nav-btn');
      if (b) b.click();
    });
    noteBtn.addEventListener('click', function () {
      var rail = document.querySelector('.notation-rail');
      if (!rail) return;
      closeMore();
      var willOpen = !rail.classList.contains('open');
      if (willOpen) closeQa();
      rail.classList.toggle('open', willOpen);
      noteBtn.classList.toggle('on', willOpen);
      noteBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
    qaBtn.addEventListener('click', function () {
      closeNotation(); closeMore();
      toggleQa();
    });
    moreBtn.addEventListener('click', function () {
      closeNotation();
      closeQa();
      var on = !more.classList.contains('on');
      more.classList.toggle('on', on);
      moreBtn.classList.toggle('on', on);
      moreBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    guideItem.addEventListener('click', function () {
      var b = document.querySelector('.guide-btn');
      if (b) b.click();
      closeMore();
      sync();
    });
    assocItem.addEventListener('click', function () {
      closeNotation(); closeQa(); closeMore();
      var b = document.querySelector('.assoc-btn');
      if (b) b.click();
      sync();
    });

    // 点空白处收起
    document.addEventListener('click', function (e) {
      if (more.classList.contains('on') && !more.contains(e.target) && !moreBtn.contains(e.target)) {
        closeMore();
      }
      var rail = document.querySelector('.notation-rail');
      if (rail && rail.classList.contains('open') && !rail.contains(e.target) && !noteBtn.contains(e.target)) {
        closeNotation();
      }
    });

    // 状态同步：问答面板、关联面板、引导模式、记号面板
    function sync() {
      var qaOn = !!document.querySelector('.qa-panel.on');
      var assocOn = !!document.querySelector('.assoc-panel.on');
      var guideOn = document.body.classList.contains('guide-on');
      qaBtn.classList.toggle('on', qaOn);
      var rail = document.querySelector('.notation-rail');
      noteBtn.classList.toggle('on', !!(rail && rail.classList.contains('open')));
      moreBtn.classList.toggle('on', more.classList.contains('on') || assocOn || guideOn);
      var st2 = guideItem.querySelector('.mi-s');
      if (st2) st2.textContent = guideOn ? '已开启' : '先隐藏解析';
    }
    if (window.MutationObserver) {
      var obs = new MutationObserver(sync);
      obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeMore(); }
    });
    sync();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
