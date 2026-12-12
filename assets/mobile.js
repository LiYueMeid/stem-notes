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
  position:fixed; inset:0; z-index:9999; background:#141210;
  display:none; flex-direction:column; padding:10px 0 0;
}
.figzoom.on{display:flex}
.figzoom .bar2{
  display:flex; align-items:center; gap:10px; padding:8px 14px 10px; color:#e9e3d6;
  font:13px/1 "Segoe UI","Microsoft YaHei",sans-serif; flex:none;
  position:relative; z-index:2; background:#141210;
}
.figzoom .bar2 span{
  min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
}
.figzoom .bar2 span{opacity:.75}
.figzoom .bar2 button{
  margin-left:auto; flex:none; border:none; background:#f3eee3;
  color:#141210; border-radius:16px; padding:7px 16px; font:12px/1 inherit; cursor:pointer;
}
.figzoom .body{
  flex:1; overflow:auto; -webkit-overflow-scrolling:touch; padding:10px 10px 28px;
  text-align:center; position:relative; z-index:1; min-height:0;
}
.figzoom img{
  display:block; margin:0 auto; max-width:none; height:auto; border-radius:8px; background:#fffdf8;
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
    box.innerHTML = '<div class="bar2"><span>图片较大，可双指缩放或左右滑动</span>' +
      '<button type="button">关闭</button></div><div class="body"></div>';
    document.body.appendChild(box);
    var body = box.querySelector('.body');

    function close() {
      box.classList.remove('on');
      body.innerHTML = '';
      document.body.style.overflow = '';
    }
    box.querySelector('button').addEventListener('click', function (e) {
      e.stopPropagation();
      close();
    });
    // 点图片以外的空白区域关闭
    box.addEventListener('click', function (e) {
      if (e.target === box || e.target === body) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
    });

    document.addEventListener('click', function (e) {
      var fig = e.target.closest && e.target.closest('figure.fig, figure.gfig');
      if (!fig) return;
      var media = fig.querySelector('svg.figsvg, svg.gsvg, img');
      if (!media) return;
      // 点在放大层自身上时直接交给关闭逻辑
      if (e.target.closest('.figzoom')) return;
      var clone = media.cloneNode(true);
      if (media.tagName.toLowerCase() === 'img') {
        var nw = media.naturalWidth || 900;
        clone.removeAttribute('width');
        clone.removeAttribute('height');
        clone.style.maxWidth = 'none';
        clone.style.width = Math.min(nw, 1600) + 'px';
        clone.style.height = 'auto';
      } else {
        var vb = media.viewBox && media.viewBox.baseVal;
        var w = (vb && vb.width) || (+media.getAttribute('width')) || 460;
        var h = (vb && vb.height) || (+media.getAttribute('height')) || 340;
        // 放大到 1.6 倍原始宽度，手机上比原图清楚
        clone.setAttribute('width', String(Math.round(w * 1.6)));
        clone.setAttribute('height', String(Math.round(h * 1.6)));
        clone.style.maxWidth = 'none';
      }
      body.innerHTML = '';
      body.appendChild(clone);
      box.classList.add('on');
      document.body.style.overflow = 'hidden';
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
