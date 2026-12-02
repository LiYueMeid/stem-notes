/* 移动端适配补丁
   1) 横向可滚动的公式块/表格：标上 scr，给出右边缘渐隐提示
   2) 图：点一下放大到全屏，双指/滚动查看细节
   只在窄屏或触摸设备上起作用。 */
(function () {
  'use strict';
  if (window.__mobilePatch) return;
  window.__mobilePatch = true;

  var isNarrow = function () {
    return window.matchMedia('(max-width: 760px)').matches;
  };

  var CSS = `
/* 可横向滚动的内容：右边缘渐隐，提示还有内容 */
.scr{
  position:relative;
  -webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 26px),rgba(0,0,0,.15));
  mask-image:linear-gradient(90deg,#000 calc(100% - 26px),rgba(0,0,0,.15));
}
.fml.scr{padding-right:26px}
/* 行内公式太长时独占一行，避免在字里行间里横向滑动 */
main x-m.scr{display:block; margin:6px 0; overflow-x:auto; padding-bottom:2px}

/* 图放大 */
.figzoom{
  position:fixed; inset:0; z-index:200; background:rgba(20,18,14,.97);
  display:none; flex-direction:column; padding:10px 0 0;
}
.figzoom.on{display:flex}
.figzoom .bar2{
  display:flex; align-items:center; gap:10px; padding:0 14px 8px; color:#e9e3d6;
  font:13px/1 "Segoe UI","Microsoft YaHei",sans-serif;
}
.figzoom .bar2 span{opacity:.75}
.figzoom .bar2 button{
  margin-left:auto; border:1px solid rgba(255,255,255,.35); background:none; color:#f3eee3;
  border-radius:16px; padding:5px 12px; font:12px/1 inherit; cursor:pointer;
}
.figzoom .body{
  flex:1; overflow:auto; -webkit-overflow-scrolling:touch; padding:6px 10px 24px; text-align:center;
}
.figzoom svg{
  display:block; width:auto; height:auto; max-width:none; background:#fffdf8; border-radius:8px; margin:0 auto;
}
`;

  function markScrollables(root) {
    var sel = '.fml, main x-m, .tbl';
    [].forEach.call(root.querySelectorAll(sel), function (el) {
      if (el.scrollWidth > el.clientWidth + 4) el.classList.add('scr');
      else el.classList.remove('scr');
    });
  }

  function buildZoom() {
    var box = document.createElement('div');
    box.className = 'figzoom';
    box.innerHTML = '<div class="bar2"><span>双指放大查看，或左右滑动</span>' +
      '<button type="button">关闭</button></div><div class="body"></div>';
    document.body.appendChild(box);
    var body = box.querySelector('.body');

    function close() {
      box.classList.remove('on');
      body.innerHTML = '';
    }
    box.querySelector('button').addEventListener('click', close);
    box.querySelector('.bar2').addEventListener('click', function (e) {
      if (e.target.tagName === 'DIV') close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
    });

    document.addEventListener('click', function (e) {
      if (!isNarrow()) return;
      var fig = e.target.closest && e.target.closest('figure.fig svg.figsvg');
      if (!fig) return;
      var ns = 'http://www.w3.org/2000/svg';
      var clone = fig.cloneNode(true);
      var w = +fig.getAttribute('width') || 460;
      // 放大到 1.6 倍原始宽度，手机上比原图清楚
      clone.setAttribute('width', String(Math.round(w * 1.6)));
      clone.setAttribute('height', String(Math.round((+fig.getAttribute('height') || 340) * 1.6)));
      body.innerHTML = '';
      body.appendChild(clone);
      box.classList.add('on');
      e.preventDefault();
    });
  }

  function init() {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    markScrollables(document);
    buildZoom();

    var t = null;
    window.addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(function () { markScrollables(document); }, 200);
    });
    // 折叠面板展开后宽度会变，重新标一次
    document.addEventListener('toggle', function (e) {
      if (e.target && e.target.tagName === 'DETAILS') setTimeout(function () { markScrollables(e.target); }, 60);
    }, true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
