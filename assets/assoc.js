/* 本页关联：把正文里指向其他章节/小节的链接汇总成一个可扫读的列表。 */
(function () {
  'use strict';
  if (window.__assocWidget) return;
  window.__assocWidget = true;

  var CSS = `
.assoc-btn{
  position:fixed; left:18px; bottom:118px; z-index:80;
  display:inline-flex; align-items:center; gap:6px;
  padding:9px 14px; border:1px solid #d9cfba; border-radius:22px;
  background:#fffdf8; color:#5c5240; font:13px/1 "Segoe UI","Microsoft YaHei",sans-serif;
  cursor:pointer; box-shadow:0 6px 18px rgba(60,50,30,.10);
  transition:background .15s, color .15s, border-color .15s;
}
.assoc-btn:hover{background:#f6f1e4; color:#1f3a5f; border-color:#c7b79a}
.assoc-btn[aria-expanded="true"]{background:#1f3a5f; border-color:#1f3a5f; color:#fff}
.assoc-panel{
  position:fixed; left:18px; bottom:166px; z-index:81;
  width:min(360px, calc(100vw - 36px)); max-height:min(64vh, 560px);
  display:flex; flex-direction:column;
  background:#fffdf8; border:1px solid #e4dccb; border-radius:10px;
  box-shadow:0 18px 44px rgba(50,42,26,.16);
  font:13px/1.75 "Segoe UI","Microsoft YaHei",sans-serif; color:#3a352c;
  opacity:0; transform:translateY(8px); pointer-events:none;
  transition:transform .18s, opacity .18s;
}
.assoc-panel.on{opacity:1; transform:none; pointer-events:auto}
.assoc-head{display:flex; align-items:center; gap:10px; padding:11px 13px 9px; border-bottom:1px solid #ece4d4}
.assoc-head h4{margin:0; font-size:14px; color:#1f3a5f; font-weight:600}
.assoc-head .x{margin-left:auto; border:none; background:none; cursor:pointer; color:#9c9484; font-size:18px; line-height:1; padding:2px 5px}
.assoc-body{overflow:auto; padding:6px 13px 12px}
.assoc-g{margin:8px 0 2px}
.assoc-g h5{margin:0 0 3px; font-size:12px; color:#8a6a1f; font-weight:600; letter-spacing:.04em}
.assoc-g a{display:block; padding:2px 0; color:#1f3a5f; text-decoration:none; font-size:12.8px; line-height:1.6}
.assoc-g a:hover{text-decoration:underline; color:#9c3327}
.assoc-empty{color:#8a8272; padding:10px 2px; font-size:12.5px}
@media print{.assoc-btn,.assoc-panel{display:none !important}}
@media (max-width:600px){.assoc-btn{bottom:112px; padding:8px 11px; font-size:12px}.assoc-panel{bottom:160px}}
`;

  var style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'assoc-btn';
  btn.setAttribute('aria-expanded', 'false');
  btn.textContent = '本页关联';
  document.body.appendChild(btn);

  var panel = document.createElement('div');
  panel.className = 'assoc-panel';
  panel.innerHTML = '<div class="assoc-head"><h4>本页关联</h4><button class="x" type="button" aria-label="关闭">×</button></div><div class="assoc-body"></div>';
  document.body.appendChild(panel);
  var body = panel.querySelector('.assoc-body');

  function findDest(file, hash) {
    if (!window.NAV) return null;
    var abs = file + (hash ? ('#' + hash) : '');
    for (var i = 0; i < window.NAV.length; i++) {
      var ps = window.NAV[i].pages || [];
      for (var j = 0; j < ps.length; j++) {
        var p = ps[j];
        if (p.u === file) {
          if (hash && p.secs) {
            for (var z = 0; z < p.secs.length; z++) {
              if (p.secs[z].u === '#' + hash || p.secs[z].u === abs) {
                return { page: p.t, label: p.secs[z].t };
              }
            }
          }
          return { page: p.t, label: null };
        }
        if (p.secs) {
          for (var k = 0; k < p.secs.length; k++) {
            if (p.secs[k].u === abs || p.secs[k].u === file) {
              return { page: p.t, label: p.secs[k].t };
            }
          }
        }
      }
    }
    return null;
  }

  function titleOf(file, hash) {
    var d = findDest(file, hash);
    if (d && d.page) return d.page;
    var chips = document.querySelectorAll('.chips a');
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].getAttribute('href') === file && chips[i].getAttribute('title')) {
        return chips[i].getAttribute('title');
      }
    }
    return file.replace(/\.html$/, '');
  }

  function labelOf(file, hash, fallback) {
    var d = findDest(file, hash);
    if (d && d.label) return d.label;
    if (/^\d+\.\d+$/.test(fallback)) return hash || fallback;
    return fallback;
  }

  function build() {
    var links = document.querySelectorAll('main a[href]');
    var byFile = {}, order = [], seen = {};
    var skip = {'index.html':1,'search.html':1,'hard.html':1,'review.html':1,'comp.html':1,'404.html':1,
                'math.html':1,'physics.html':1,'chemistry.html':1,'japanese.html':1,'geography.html':1,
                'chinese.html':1,'english.html':1,'biology.html':1};
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var href = a.getAttribute('href') || '';
      if (href.indexOf('.html') === -1) continue;
      var parts = href.split('#');
      var file = parts[0], hash = parts[1] || '';
      if (!file || skip[file]) continue;
      if (file === (location.pathname.split('/').pop() || '')) continue;
      var key = file + '#' + hash;
      if (seen[key]) continue;
      seen[key] = 1;
      var txt = (a.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt) continue;
      var groupKey = file.replace(/-s\d+\.html$/, '.html');
      if (!byFile[groupKey]) { byFile[groupKey] = []; order.push(groupKey); }
      byFile[groupKey].push({ href: href, text: txt, hash: hash, file: file });
    }
    if (!order.length) {
      body.innerHTML = '<p class="assoc-empty">这一页还没有指向其他小节的链接。</p>';
      return;
    }
    var html = '';
    for (var k = 0; k < order.length; k++) {
      var f = order[k];
      html += '<div class="assoc-g"><h5>' + titleOf(f, byFile[f][0].hash) + '</h5>';
      for (var j = 0; j < byFile[f].length; j++) {
        var it = byFile[f][j];
        var label = labelOf(it.file, it.hash, it.text);
        html += '<a href="' + it.href.replace(/"/g, '&quot;') + '">' + label + '</a>';
      }
      html += '</div>';
    }
    body.innerHTML = html;
  }

  function open(on) {
    panel.classList.toggle('on', on);
    btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (!on) return;
    if (window.NAV) { build(); return; }
    if (window.__assocNavLoading) return;
    window.__assocNavLoading = true;
    var s = document.createElement('script');
    s.src = 'assets/nav-index.js';
    s.onload = function () { window.__assocNavLoading = false; build(); };
    s.onerror = function () { window.__assocNavLoading = false; build(); };
    document.head.appendChild(s);
    build();
  }

  btn.addEventListener('click', function () {
    open(!panel.classList.contains('on'));
  });
  panel.querySelector('.x').addEventListener('click', function () { open(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') open(false);
  });
})();
