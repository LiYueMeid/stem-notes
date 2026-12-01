
(function(){
  const SYM = {
    alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',varepsilon:'ε',zeta:'ζ',
    eta:'η',theta:'θ',vartheta:'ϑ',iota:'ι',kappa:'κ',lambda:'λ',mu:'μ',nu:'ν',
    xi:'ξ',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',upsilon:'υ',phi:'φ',varphi:'φ',
    chi:'χ',psi:'ψ',omega:'ω',Gamma:'Γ',Delta:'Δ',Theta:'Θ',Lambda:'Λ',Xi:'Ξ',
    Pi:'Π',Sigma:'Σ',Phi:'Φ',Psi:'Ψ',Omega:'Ω',
    le:'\u2009≤\u2009',leq:'\u2009≤\u2009',ge:'\u2009≥\u2009',geq:'\u2009≥\u2009',
    ne:'\u2009≠\u2009',neq:'\u2009≠\u2009',lt:'\u2009&lt;\u2009',gt:'\u2009&gt;\u2009',
    approx:'\u2009≈\u2009',equiv:'\u2009≡\u2009',sim:'\u2009∼\u2009',cong:'\u2009≅\u2009',
    propto:'\u2009∝\u2009',pm:'±',mp:'∓',
    times:'×',div:'÷',cdot:'\u2009·\u2009',cdots:'⋯',ldots:'…',dots:'…',circ:'∘',bullet:'•',
    infty:'∞',partial:'∂',nabla:'∇',prime:'′',angle:'∠',perp:'\u2009⊥\u2009',parallel:'\u2009∥\u2009',
    triangle:'△',square:'□',star:'⋆',degree:'°',
    in:'\u2009∈\u2009',notin:'\u2009∉\u2009',ni:'∋',subset:'\u2009⊂\u2009',subseteq:'\u2009⊆\u2009',
    subsetneq:'\u2009⊊\u2009',supsetneq:'\u2009⊋\u2009',mid:'\u2009|\u2009',not:'\u0338',ll:'\u2009≪\u2009',gg:'\u2009≫\u2009',
    supset:'\u2009⊃\u2009',supseteq:'\u2009⊇\u2009',
    cup:'∪',cap:'∩',varnothing:'∅',emptyset:'∅',complement:'∁',
    forall:'∀',exists:'∃',nexists:'∄',neg:'¬',lnot:'¬',land:'∧',lor:'∨',
    Rightarrow:'\u2009⇒\u2009',Leftarrow:'\u2009⇐\u2009',Leftrightarrow:'\u2009⇔\u2009',
    rightarrow:'→',to:'→',
    leftarrow:'←',leftrightarrow:'↔',mapsto:'↦',implies:'\u2009⟹\u2009',iff:'\u2009⟺\u2009',
    because:'∵',therefore:'∴',uparrow:'↑',downarrow:'↓',
    sum:'∑',prod:'∏',int:'∫',iint:'∬',oint:'∮',lim:'lim',max:'max',min:'min',
    sin:'sin',cos:'cos',tan:'tan',cot:'cot',sec:'sec',csc:'csc',
    arcsin:'arcsin',arccos:'arccos',arctan:'arctan',
    ln:'ln',log:'log',lg:'lg',exp:'exp',sup:'sup',inf:'inf',det:'det',gcd:'gcd',
    lvert:'|',rvert:'|',vert:'|',Vert:'‖',lVert:'‖',rVert:'‖',
    langle:'⟨',rangle:'⟩',lceil:'⌈',rceil:'⌉',lfloor:'⌊',rfloor:'⌋',
    quad:'\u2003',qquad:'\u2003\u2003',',':'\u2009',';':'\u2005',':':'\u2005',' ':'\u2009',
    '!':'', style:'', displaystyle:'', limits:'', nolimits:'',
    bar:'', hat:'', widetilde:'', overline:'', mathbb:'', mathrm:'', operatorname:'',
    big:'', Big:'', bigg:'', Bigg:'', left:'', right:''
  };
  const FUNCS = new Set(['sum','prod','int','iint','oint','lim','max','min','sin','cos','tan',
    'cot','sec','csc','arcsin','arccos','arctan','ln','log','lg','exp','det','gcd','sup','inf']);

  function tokenize(s){
    const t=[]; let i=0;
    while(i<s.length){
      const c=s[i];
      if(c==='\\'){
        let j=i+1, name='';
        if(/[a-zA-Z]/.test(s[j]||'')){
          while(j<s.length && /[a-zA-Z]/.test(s[j])) name+=s[j++];
          if(s[j]===' ') j++;                 // TeX 规则：命令名后的空格不输出
          t.push({k:'cmd',v:name}); i=j;
        }else{
          name=s[j]||'';
          if(name==='\\' || SYM[name]!==undefined){ t.push({k:'cmd',v:name}); }
          else { t.push({k:'ch',v:name}); }
          i=j+1;
        }
      }else if(c==='{'){t.push({k:'{' }); i++}
      else if(c==='}'){t.push({k:'}' }); i++}
      else if(c==='^'){t.push({k:'sup'}); i++}
      else if(c==='_'){t.push({k:'sub'}); i++}
      else if(c==='~'){t.push({k:'ch',v:'\u00a0'}); i++}
      else {t.push({k:'ch',v:c}); i++}
    }
    return t;
  }
  function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}

  /* 读一个“原子”：{...} 或单个 token */
  function atom(ts,i){
    if(ts[i] && ts[i].k==='{'){
      const r=render(ts,i+1);
      return {html:r.html, i:r.i+1};
    }
    if(ts[i] && ts[i].k==='cmd'){
      const h=cmdHTML(ts[i].v);
      return {html:h, i:i+1};
    }
    if(ts[i] && ts[i].k==='ch'){ return {html:esc(ts[i].v), i:i+1}; }
    return {html:'', i:i+1};
  }
  function render(ts,start){
    let out='';
    let i=start;
    while(i<ts.length){
      if(ts[i].k==='}') return {html:out,i};
      const tk=ts[i];
      if(tk.k==='ch'){ out+=esc(tk.v); i++; }
      else if(tk.k==='cmd'){
        if(tk.v==='frac'||tk.v==='dfrac'||tk.v==='tfrac'){
          const a=atom(ts,i+1), b=atom(ts,a.i);
          out+=`<span class="fr"><span class="n">${a.html}</span><span class="d">${b.html}</span></span>`;
          i=b.i;
        }else if(tk.v==='sqrt'){
          let idx='';
          if(ts[i+1] && ts[i+1].k==='ch' && ts[i+1].v==='['){
            // \sqrt[n]{...}
            let j=i+2, buf=[];
            while(j<ts.length && !(ts[j].k==='ch'&&ts[j].v===']')){buf.push(ts[j]);j++}
            idx=render(buf,0).html; i=j;
          }
          const a=atom(ts,i+1);
          out+=`<span class="sq">${idx?`<span class="idx">${idx}</span>`:''}<span class="rad">${a.html}</span></span>`;
          i=a.i;
        }else if(tk.v==='text'||tk.v==='mathrm'||tk.v==='operatorname'||tk.v==='textrm'){
          const a=atom(ts,i+1);
          out+=`<span class="txt">${a.html}</span>`;
          i=a.i;
        }else if(tk.v==='vec'||tk.v==='overrightarrow'){
          const a=atom(ts,i+1);
          out+=`<span class="v"><span style="border-top:1px solid currentColor;padding:0 .12em">${a.html}</span></span>`;
          i=a.i;
        }else if(tk.v==='overline'||tk.v==='bar'){
          const a=atom(ts,i+1);
          out+=`<span style="border-top:1px solid currentColor;padding:0 .1em">${a.html}</span>`;
          i=a.i;
        }else if(tk.v==='hat'||tk.v==='widehat'){
          const a=atom(ts,i+1);
          out+=`<span style="position:relative">${a.html}<span style="position:absolute;left:50%;top:-.62em;transform:translateX(-50%);font-size:.7em">^</span></span>`;
          i=a.i;
        }else if(tk.v==='binom'){
          const a=atom(ts,i+1), b=atom(ts,a.i);
          out+=`<span class="mx" style="border-left:0;border-right:0">(</span><span style="display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;line-height:1.1;font-size:.9em">${a.html}<span style="border-top:1px solid">${b.html}</span></span><span style="border-left:0">)</span>`;
          i=b.i;
        }else if(tk.v==='begin'){
          // \begin{cases} 行1 & 行1注 \\ 行2 & 行2注 \end{cases}
          const a=atom(ts,i+1);
          let j=a.i, rows=[[]];
          while(j<ts.length && !(ts[j].k==='cmd'&&ts[j].v==='end')){
            if(ts[j].k==='cmd' && ts[j].v.charCodeAt(0)===92){ rows.push([]); j++; continue; }
            rows[rows.length-1].push(ts[j]); j++;
          }
          if(ts[j] && ts[j].k==='cmd' && ts[j].v==='end'){
            j++;
            if(ts[j] && ts[j].k==='cmd'){ j++; }        // 吃掉 \\{cases\\}
            if(ts[j] && ts[j].k==='{'){ let d=1; j++; while(j<ts.length&&d>0){ if(ts[j].k==='{')d++; if(ts[j].k==='}')d--; j++; } }
          }
          let html='<span class="cases"><span class="br">{</span><span class="cbody">';
          for(const r of rows){
            const idx=r.findIndex(t=>t.k==='ch'&&t.v==='&');
            const L=idx>=0?r.slice(0,idx):r, R=idx>=0?r.slice(idx+1):[];
            html+=`<span class="crow"><span>${render(L,0).html}</span><span>${render(R,0).html}</span></span>`;
          }
          html+='</span></span>';
          out+=html; i=j;
        }else if(tk.v==='sum'||tk.v==='prod'||tk.v==='int'||tk.v==='iint'||tk.v==='oint'||tk.v==='lim'){
          let h=`<span class="bigop"><span class="s">${SYM[tk.v]}</span></span>`;
          // 取下限/上限
          let sub=null,sup=null, j=i+1;
          while(j<ts.length && (ts[j].k==='sub'||ts[j].k==='sup')){
            const a=atom(ts,j+1);
            if(ts[j].k==='sub') sub=a.html; else sup=a.html;
            j=a.i;
          }
          let inner='';
          if(tk.v==='lim'){
            h=`<span class="bigop"><span class="s" style="font-size:1.15em;font-style:normal">lim</span><span class="b" style="margin-top:-.2em">${sub||''}</span></span>`;
          }else{
            h=`<span class="bigop">${sup?`<span class="t">${sup}</span>`:''}<span class="s">${SYM[tk.v]}</span>${sub?`<span class="b">${sub}</span>`:''}</span>`;
          }
          out+=h; i=j;
        }else if(tk.v==='left'||tk.v==='right'||tk.v==='big'||tk.v==='Big'||tk.v==='bigg'||tk.v==='Bigg'||tk.v==='displaystyle'||tk.v==='limits'||tk.v==='nolimits'){
          i++;
        }else if(tk.v.charCodeAt(0)===92){
          out+='<br>'; i++;
        }else{
          out+=cmdHTML(tk.v); i++;
        }
      }
      else if(tk.k==='sup'||tk.k==='sub'){
        const a=atom(ts,i+1);
        out+= tk.k==='sup'?`<sup>${a.html}</sup>`:`<sub>${a.html}</sub>`;
        i=a.i;
      }
      else { i++; }
    }
    return {html:out,i};
  }
  function cmdHTML(name){
    if(SYM[name]!==undefined){
      const v=SYM[name];
      if(['sin','cos','tan','cot','sec','csc','arcsin','arccos','arctan','ln','log','lg','exp','max','min','lim','det','gcd','sup','inf'].includes(name))
        return `<span class="op" style="font-style:normal">${v}</span>`;
      return v;
    }
    const g={lb:'⟦',rb:'⟧'}[name];
    return g||'';
  }
  function tex(src){
    return render(tokenize(src),0).html;
  }
  window.__tex = tex;
  document.querySelectorAll('x-m').forEach(el=>{
    const src=el.textContent;
    try{ el.innerHTML=tex(src); }catch(e){ console.warn(e,src); }
  });
})();



/* ---- 页内小节高亮 ---- */
(function(){
  var links = [].slice.call(document.querySelectorAll('.secnav a[href^="#"]'));
  if (!links.length) return;
  var map = {};
  links.forEach(function(a){ map[a.getAttribute('href').slice(1)] = a; });
  if (!('IntersectionObserver' in window)) return;
  var obs = new IntersectionObserver(function(es){
    es.forEach(function(e){
      if (e.isIntersecting){
        links.forEach(function(a){ a.style.background=''; a.style.color=''; });
        var a = map[e.target.id];
        if (a){ a.style.background='#ece5d6'; a.style.color='var(--blue)'; }
      }
    });
  }, { rootMargin: '-70px 0px -70% 0px' });
  Object.keys(map).forEach(function(id){
    var el = document.getElementById(id); if (el) obs.observe(el);
  });
})();

/* ---- 页内搜索 ---- */
(function(){
  var q = document.getElementById('q');
  if (!q) return;
  var items = [].slice.call(document.querySelectorAll('.item'));
  var text = items.map(function(el){ return el.textContent.toLowerCase(); });
  var empty = document.getElementById('empty');
  q.addEventListener('input', function(){
    var v = q.value.trim().toLowerCase();
    var n = 0;
    if (!v){ items.forEach(function(el){ el.style.display=''; }); if(empty) empty.style.display='none'; return; }
    items.forEach(function(el, i){
      var on = text[i].indexOf(v) >= 0;
      el.style.display = on ? '' : 'none';
      if (on) n++;
    });
    if (empty) empty.style.display = n ? 'none' : 'block';
  });
})();

window.scrollToTop = function(){ window.scrollTo({top:0, behavior:'smooth'}); };

/* ---- 逐步推导播放器 ---- */
(function(){
  var SPEED = 1600;
  var list = [].slice.call(document.querySelectorAll('.qt'));
  if (!list.length) return;
  list.forEach(function(qt){
    var sts = [].slice.call(qt.querySelectorAll('.qt-a > .st, .qt-a > .calc'));
    if (sts.length < 3) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stepbtn';
    btn.textContent = '逐步';
    qt.appendChild(btn);
    var timer = null, idx = 0, state = 'idle';

    function clearAll(){
      if (timer){ clearTimeout(timer); timer = null; }
      qt.classList.remove('stepmode');
      sts.forEach(function(s){ s.classList.remove('on','now','done'); });
      qt.querySelectorAll('.mv[data-done]').forEach(function(el){ el.removeAttribute('data-done'); });
      document.querySelectorAll('body > .mv-fly').forEach(function(el){ el.remove(); });
      idx = 0;
      state = 'idle';
      btn.textContent = '逐步';
    }
    function mergeAnim(row){
      var t = row.querySelector('.mv[data-from]');
      if (!t || t.getAttribute('data-done')) return;
      t.setAttribute('data-done','1');
      var tr = t.getBoundingClientRect();
      (t.getAttribute('data-from') || '').split(',').forEach(function(id){
        var s = document.getElementById(id);
        if (!s) return;
        var r = s.getBoundingClientRect();
        var c = s.cloneNode(true);
        c.style.cssText = 'position:fixed;left:'+r.left+'px;top:'+r.top+'px;margin:0;'+
                          'z-index:9999;pointer-events:none;transform-origin:center;'+
                          'transition:transform .78s cubic-bezier(.45,0,.25,1),opacity .78s';
        document.body.appendChild(c);
        var dx = (tr.left + tr.width/2) - (r.left + r.width/2);
        var dy = (tr.top + tr.height/2) - (r.top + r.height/2);
        requestAnimationFrame(function(){
          c.style.transform = 'translate('+dx+'px,'+dy+'px) scale(.4)';
          c.style.opacity = '0.15';
        });
        setTimeout(function(){ if (c.parentNode) c.parentNode.removeChild(c); }, 820);
      });
    }
    function show(i){
      if (i > 0) sts[i-1].classList.remove('now');
      sts[i].classList.add('on','now');
      if (i > 0) sts[i-1].classList.add('done');
      setTimeout(function(){ mergeAnim(sts[i]); }, 260);
    }
    function tick(){
      if (idx >= sts.length){
        timer = null; state = 'done';
        sts[sts.length-1].classList.remove('now');
        sts[sts.length-1].classList.add('done');
        btn.textContent = '重播';
        return;
      }
      show(idx);
      var d = sts[idx].classList.contains('calc') ? 2900 : 1600;
      idx++;
      timer = setTimeout(tick, d);
    }
    function start(){
      clearAll();
      qt.classList.add('stepmode');
      state = 'playing';
      btn.textContent = '暂停';
      tick();
    }
    function pause(){
      if (timer){ clearTimeout(timer); timer = null; }
      state = 'paused';
      btn.textContent = '继续';
    }
    function resume(){
      state = 'playing';
      btn.textContent = '暂停';
      timer = setTimeout(tick, 220);
    }
    btn.addEventListener('click', function(){
      if (state === 'idle') start();
      else if (state === 'playing') pause();
      else if (state === 'paused') resume();
      else clearAll();
    });
  });
})();
