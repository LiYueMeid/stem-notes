/* 移动端统一底栏：目录 / 记号 / 问答 / 更多
   只在窄屏显示，桌面端不占用版面；记号面板向下滚动自动收起。
   不拦截浏览器全屏，使用 safe-area 与动态视口高度适配地址栏收起。 */
(function () {
  'use strict';
  if (window.__dockWidget) return;
  window.__dockWidget = true;


  function build() {
    if (!document.body) return;
    document.body.classList.add('has-dock');
    var meta = document.querySelector('meta[name="viewport"]');
    if (meta && meta.content.indexOf('viewport-fit') < 0) {
      meta.setAttribute('content', meta.content + ', viewport-fit=cover');
    }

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
