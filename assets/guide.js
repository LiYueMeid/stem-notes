/* 引导模式：默认隐藏每道题的解析，先自己试，再点开对照。
   偏好存 localStorage；打印时自动全部展开。 */
(function () {
  'use strict';
  if (window.__guideWidget) return;
  window.__guideWidget = true;

  var CSS = `
.guide-btn{
  position:fixed; left:18px; bottom:72px; z-index:80;
  display:inline-flex; align-items:center; gap:6px;
  padding:9px 14px; border:1px solid #d9cfba; border-radius:22px;
  background:#fffdf8; color:#5c5240; font:13px/1 "Segoe UI","Microsoft YaHei",sans-serif;
  cursor:pointer; box-shadow:0 6px 18px rgba(60,50,30,.10);
  transition:background .15s, color .15s, border-color .15s;
}
.guide-btn:hover{background:#f6f1e4; color:#1f3a5f; border-color:#c7b79a}
.guide-btn[aria-pressed="true"]{background:#1f3a5f; border-color:#1f3a5f; color:#fff}
.guide-reveal{
  display:none; margin:2px 0 12px; padding:7px 14px;
  border:1px dashed #9fb0c4; border-radius:8px;
  background:#f4f7fa; color:#1f3a5f; font:13.5px/1.4 "Segoe UI","Microsoft YaHei",sans-serif;
  cursor:pointer;
}
.guide-reveal:hover{background:#e9eff6}
body.guide-on .qt .guide-reveal{display:inline-block}
body.guide-on .qt:not(.revealed) .qt-a{display:none}
body.guide-on .qt.revealed .guide-reveal{display:none}
@media print{
  body.guide-on .qt .qt-a{display:block !important}
  .guide-btn,.guide-reveal{display:none !important}
}
@media (max-width:600px){
  .guide-btn{padding:8px 11px; font-size:12px; bottom:68px}
}`;

  var style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'guide-btn';
  btn.innerHTML = '<span class="lbl">引导模式</span>';
  btn.setAttribute('aria-pressed', 'false');
  document.body.appendChild(btn);

  function initQuestions() {
    var qs = document.querySelectorAll('.qt');
    for (var i = 0; i < qs.length; i++) {
      var qt = qs[i];
      if (qt.querySelector(':scope > .guide-reveal')) continue;
      var ans = qt.querySelector(':scope > .qt-a');
      if (!ans) continue;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'guide-reveal';
      b.textContent = '先自己试，再点开解析';
      (function (q) {
        b.addEventListener('click', function () {
          q.classList.add('revealed');
        });
      })(qt);
      ans.parentNode.insertBefore(b, ans);
    }
  }

  function setGuide(on) {
    document.body.classList.toggle('guide-on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    try { localStorage.setItem('guide-mode', on ? '1' : '0'); } catch (e) {}
  }

  btn.addEventListener('click', function () {
    setGuide(!document.body.classList.contains('guide-on'));
  });

  function start() {
    initQuestions();
    var saved = null;
    try { saved = localStorage.getItem('guide-mode'); } catch (e) {}
    if (saved === '1') setGuide(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
