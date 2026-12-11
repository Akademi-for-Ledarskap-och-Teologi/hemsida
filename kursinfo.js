/* =====================================================================
   ALT – kursinfo i popup
   Används av programblocken (teologiaret, pastorsprogram, teologiprogram,
   diakoniterminen, missionsterminen) och kurskatalogen.

   Klickar man på en kursruta öppnas en ruta med kursens uppgifter, en knapp
   till kursplanen och texten under "Innehåll och arbetsformer", som läses
   direkt ur kursplanens PDF (SharePoint: Antagning › Katalogdata › Kursplaner,
   med Drive-mappen "KURSPLANER HEMSIDA" som reserv).
   Byts en kursplan ut syns den nya texten automatiskt.

   Blocken anropar:
     ALTKurs.bind(root, '.kort-klass', function(kortet){ return info; })
   där info = { code, name, hp, color, tags:[…], notes:[…],
                pdfs:[{ id:'Drive-id', label:'Kursplan' }], fallback:'url' }
   ===================================================================== */
(function(){
  if (window.ALTKurs) return;

  var KEY = 'AIzaSyAEunCE3KQD22E1s5goQSIj6G29QB_-Npc';           // samma läsnyckel som blocken
  var PDFJS = window.ALTKURS_PDFJS || 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
  var CACHE = 'altkurs-v1:';                                        // + Drive-id, sparar utdraget i webbläsaren
  var START = [/^Innehåll och arbetsformer\b/i, /^Kursens innehåll\b/, /^Kursinnehåll\b/, /^Innehåll\b/];
  /* Nästa rubrik – bara med versal och i rubrikspalten, så att en brödtextrad som börjar med "litteratur" inte stoppar */
  var STOP = /^(Examinationsformer|Examination|Betygsskala|Betyg|Kursutveckling|Kurslitteratur|Litteratur|Övrigt|Övriga föreskrifter|Förkunskapskrav|Behörighetskrav|Mål)\b/;

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }

  /* ---------- PDF → text ---------- */
  var libP = null;
  function lib(){
    if (!libP) libP = import(PDFJS + 'pdf.min.mjs').then(function(m){ m.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; return m; });
    return libP;
  }
  var KP_API = 'https://alt-antagning-api.azurewebsites.net/api/kursplaner';
  function pdfUrl(id){
    if (window.ALTKURS_PDF_URL) return window.ALTKURS_PDF_URL(id);
    id = String(id);
    if (id.indexOf('sp:') === 0) return KP_API + '/' + encodeURIComponent(id.slice(3));   // SharePoint
    return 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media&key=' + KEY;
  }

  /* Rader i läsordning: textbitar med samma höjd på sidan blir en rad (rubriken i vänsterspalten hamnar först). */
  function pageLines(content){
    var rows = [];
    content.items.forEach(function(it){
      if (!it.str || !it.str.trim()) return;
      var y = it.transform[5], x = it.transform[4], h = Math.abs(it.transform[3]) || it.height || 10;
      var row = null;
      for (var i = 0; i < rows.length; i++) if (Math.abs(rows[i].y - y) < h * 0.5) { row = rows[i]; break; }
      if (!row) { row = { y:y, h:h, parts:[] }; rows.push(row); }
      row.parts.push({ x:x, s:it.str, w:it.width || 0 });
    });
    rows.sort(function(a, b){ return b.y - a.y; });
    return rows.map(function(r){
      r.parts.sort(function(a, b){ return a.x - b.x; });
      var s = '', end = null;
      r.parts.forEach(function(p){
        if (end != null && p.x - end > r.h * 0.15 && !/\s$/.test(s) && !/^\s/.test(p.s)) s += ' ';
        s += p.s; end = p.x + p.w;
      });
      return { y:r.y, h:r.h, x:r.parts[0].x, s:s.replace(/\s+/g, ' ').trim() };
    });
  }

  function extract(pages){
    /* Sidhuvud/sidfot: rader som återkommer på flera sidor, och rena sidnummer */
    var seen = {};
    pages.forEach(function(ls){ var u = {}; ls.forEach(function(l){ if (!u[l.s]) { u[l.s] = 1; seen[l.s] = (seen[l.s] || 0) + 1; } }); });
    var lines = [];
    pages.forEach(function(ls, pi){
      var prev = null;
      ls.forEach(function(l){
        if (/^(sida\s*)?\d{1,2}(\s*\(\d+\))?$/i.test(l.s)) return;
        if (pages.length > 1 && seen[l.s] > 1 && l.s.length < 120) return;
        var gap = prev ? prev.y - l.y : 0;
        lines.push({ s:l.s, h:l.h, x:l.x, gap:gap, page:pi, first:!prev });
        prev = l;
      });
    });
    /* Hitta rubriken */
    var from = -1, head = null;
    for (var k = 0; k < START.length && from < 0; k++) {
      for (var i = 0; i < lines.length; i++) if (START[k].test(lines[i].s)) { from = i; head = START[k]; break; }
    }
    if (from < 0) return '';
    var out = [], body = lines[from].s.replace(head, '').replace(/^[\s:–-]+/, '');
    var headX = lines[from].x;
    if (body) { out.push({ s:body, br:false }); }
    for (var j = from + 1; j < lines.length; j++) {
      var l = lines[j];
      if (STOP.test(l.s) && Math.abs(l.x - headX) < 6) break;
      var br = !l.first && l.gap > l.h * 1.75;   // större radavstånd = nytt stycke
      if (/^[•·▪–-]\s/.test(l.s)) br = true;
      out.push({ s:l.s, br:br });
    }
    /* Sätt ihop stycken */
    var paras = [], cur = '';
    out.forEach(function(o){
      if (o.br && cur) { paras.push(cur); cur = ''; }
      if (!cur) cur = o.s;
      else if (/[a-zåäö]-$/.test(cur) && /^[a-zåäö]/.test(o.s)) cur = cur.slice(0, -1) + o.s;
      else cur += ' ' + o.s;
    });
    if (cur) paras.push(cur);
    return paras.map(function(p){ return p.replace(/\s+([,.;:])/g, '$1').trim(); }).filter(Boolean).join('\n\n');
  }

  var jobs = {};
  function innehall(id){
    if (jobs[id]) return jobs[id];
    try { var c = localStorage.getItem(CACHE + id); if (c) return (jobs[id] = Promise.resolve(c)); } catch (e) {}
    jobs[id] = Promise.all([lib(), fetch(pdfUrl(id)).then(function(r){ if (!r.ok) throw new Error('PDF ' + r.status); return r.arrayBuffer(); })])
      .then(function(res){ return res[0].getDocument({ data:new Uint8Array(res[1]), isEvalSupported:false }).promise; })
      .then(function(doc){
        var ps = [];
        for (var p = 1; p <= Math.min(doc.numPages, 6); p++) ps.push(doc.getPage(p).then(function(pg){ return pg.getTextContent(); }).then(pageLines));
        return Promise.all(ps);
      })
      .then(function(pages){
        var t = extract(pages);
        if (t.length < 40) t = '';
        if (t.length > 6000) t = t.slice(0, 6000).replace(/\s\S*$/, '') + ' …';
        try { if (t) localStorage.setItem(CACHE + id, t); } catch (e) {}
        return t;
      })
      .catch(function(e){ delete jobs[id]; console.warn('[ALT] Kursplanen kunde inte läsas:', e); return null; });
    return jobs[id];
  }

  /* ---------- Popup ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.altkm{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:24px;' +
      '--ink:#1c1c1c;--muted:#5a5652;--card:#FBF9F7;--bg:#EDE5E0;--accent:#c07a63;' +
      'font-family:"EB Garamond",Garamond,Georgia,serif;color:var(--ink);-webkit-font-smoothing:antialiased}' +
    '.altkm *{box-sizing:border-box}' +
    '.altkm-bd{position:absolute;inset:0;background:rgba(28,28,28,.5);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);animation:altkm-f .25s both}' +
    '.altkm-box{position:relative;width:min(680px,100%);max-height:min(88vh,900px);display:flex;flex-direction:column;background:var(--card);border-radius:24px;box-shadow:0 24px 70px rgba(0,0,0,.3);overflow:hidden;animation:altkm-u .4s cubic-bezier(.2,.8,.2,1) both}' +
    '.altkm-top{position:relative;background:var(--c);color:var(--fg);padding:30px 64px 26px 32px}' +
    '.altkm-top .code{font-family:"Archivo Black","Arial Black",sans-serif;font-size:12px;letter-spacing:.08em;opacity:.85}' +
    '.altkm-top h3{margin:8px 0 0;font-family:"Archivo Black","Arial Black",sans-serif;font-weight:400;font-size:clamp(22px,4vw,30px);line-height:1.1;text-transform:uppercase;letter-spacing:-.01em;overflow-wrap:anywhere;color:inherit}' +
    '.altkm-top .hp{display:inline-block;margin-top:14px;font-family:"Archivo Black","Arial Black",sans-serif;font-size:12px;letter-spacing:.04em;background:rgba(255,255,255,.9);color:#1c1c1c;border-radius:6px;padding:4px 10px}' +
    '.altkm-x{position:absolute;top:16px;right:16px;width:40px;height:40px;border:0;border-radius:50%;background:rgba(255,255,255,.9);color:#1c1c1c;font-size:24px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}' +
    '.altkm-x:hover{background:#fff}' +
    '.altkm-in{overflow:auto;padding:24px 32px 8px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}' +
    '.altkm-tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}' +
    '.altkm-tag{font-size:15px;line-height:1.3;border-radius:6px;padding:4px 10px;background:var(--bg)}' +
    '.altkm-note{position:relative;font-size:17px;line-height:1.4;border-radius:12px;padding:10px 14px 10px 32px;margin:0 0 10px;background:#e3e9ee}' +
    '.altkm-note::before{content:"";position:absolute;left:13px;top:17px;width:8px;height:8px;border-radius:50%;background:#2f575f}' +
    '.altkm h4{margin:22px 0 10px;font-family:"Archivo Black","Arial Black",sans-serif;font-weight:400;font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:var(--accent)}' +
    '.altkm-txt p{margin:0 0 12px;font-size:19px;line-height:1.55}' +
    '.altkm-txt .src{font-size:15px;color:var(--muted);font-style:italic}' +
    '.altkm-sk{height:14px;border-radius:7px;margin:10px 0;background:linear-gradient(90deg,#ece6e1 0%,#f6f2ee 50%,#ece6e1 100%);background-size:200% 100%;animation:altkm-s 1.2s linear infinite}' +
    '.altkm-ft{display:flex;gap:10px;flex-wrap:wrap;padding:18px 32px 24px;border-top:1px solid rgba(28,28,28,.08)}' +
    '.altkm-b{display:inline-flex;align-items:center;gap:8px;border:0;border-radius:12px;padding:14px 22px;font-family:"Archivo Black","Arial Black",sans-serif;font-size:13px;letter-spacing:.04em;text-transform:uppercase;cursor:pointer;text-decoration:none;background:var(--accent);color:#fff;transition:transform .2s}' +
    '.altkm-b:hover{transform:scale(1.04)}' +
    '.altkm-b.line{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--ink)}' +
    '.altkm :focus-visible{outline:3px solid var(--accent);outline-offset:3px}' +
    '@keyframes altkm-f{from{opacity:0}}@keyframes altkm-u{from{opacity:0;transform:translateY(28px)}}@keyframes altkm-s{to{background-position:-200% 0}}' +
    '@media(max-width:640px){.altkm{padding:0;align-items:flex-end}' +
      '.altkm-box{max-height:92vh;border-radius:22px 22px 0 0}' +
      '.altkm-top{padding:26px 60px 22px 22px}.altkm-in{padding:20px 22px 6px}.altkm-ft{padding:14px 22px calc(18px + env(safe-area-inset-bottom))}' +
      '.altkm-b{flex:1;justify-content:center;padding:14px 12px}.altkm-txt p{font-size:18px}}' +
    '@media(prefers-reduced-motion:reduce){.altkm *{animation:none!important;transition:none!important}}' +
    /* Klickbara kursrutor i blocken */
    '[data-altkurs]{cursor:pointer}';
  document.head.appendChild(css);

  var open = null;
  function close(){
    if (!open) return;
    var o = open; open = null;
    o.el.remove();
    document.documentElement.style.overflow = o.ov;
    document.removeEventListener('keydown', onKey, true);
    if (o.back && o.back.focus) try { o.back.focus({ preventScroll:true }); } catch (e) {}
  }
  function onKey(e){
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') {   // håll fokus i rutan
      var f = open.el.querySelectorAll('a[href],button'); if (!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  }

  /* Ljusa ämnesfärger får svart text i toppen */
  function light(hex){
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); if (!m) return false;
    var n = parseInt(m[1], 16), c = [n >> 16, n >> 8 & 255, n & 255].map(function(v){ v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] > .3;
  }

  function show(info, back){
    close();
    var pdfs = (info.pdfs || []).filter(function(p){ return p && p.id; });
    var el = document.createElement('div');
    el.className = 'altkm';
    el.innerHTML =
      '<div class="altkm-bd" data-x></div>' +
      '<div class="altkm-box" role="dialog" aria-modal="true" aria-labelledby="altkm-h" style="--c:' + esc(info.color || '#2f575f') + ';--fg:' + (light(info.color) ? '#1c1c1c' : '#fff') + '">' +
        '<div class="altkm-top"><p class="code" style="margin:0">' + esc(info.code) + '</p><h3 id="altkm-h">' + esc(info.name) + '</h3>' +
          (info.hp ? '<span class="hp">' + esc(info.hp) + '</span>' : '') +
          '<button type="button" class="altkm-x" data-x aria-label="Stäng">×</button></div>' +
        '<div class="altkm-in">' +
          ((info.tags || []).length ? '<div class="altkm-tags">' + info.tags.map(function(t){ return '<span class="altkm-tag">' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
          (info.notes || []).filter(Boolean).map(function(n){ return '<p class="altkm-note">' + esc(n) + '</p>'; }).join('') +
          '<h4>Innehåll och arbetsformer</h4><div class="altkm-txt" aria-live="polite">' +
            (pdfs.length ? '<div class="altkm-sk"></div><div class="altkm-sk"></div><div class="altkm-sk" style="width:70%"></div>' :
              '<p class="src">Kursplanen finns inte uppladdad än. Se alla kursplaner på sidan Kursplaner.</p>') +
          '</div>' +
        '</div>' +
        '<div class="altkm-ft">' +
          (pdfs.length ? pdfs.map(function(p){ return '<a class="altkm-b" href="' + esc(viewUrl(p.id)) + '" target="_blank" rel="noopener">' + esc(p.label || 'Kursplan') + ' ↓</a>'; }).join('')
                       : '<a class="altkm-b" href="' + esc(info.fallback || 'https://altutbildning.se/kursplaner') + '">Kursplaner →</a>') +
          '<button type="button" class="altkm-b line" data-x>Stäng</button>' +
        '</div>' +
      '</div>';
    el.addEventListener('click', function(e){ if (e.target.closest('[data-x]')) close(); });
    document.body.appendChild(el);
    open = { el:el, back:back, ov:document.documentElement.style.overflow };
    document.documentElement.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey, true);
    el.querySelector('.altkm-x').focus({ preventScroll:true });

    if (!pdfs.length) return;
    var box = el.querySelector('.altkm-txt'), mine = open;
    innehall(pdfs[0].id).then(function(t){
      if (open !== mine) return;
      box.innerHTML = t ? t.split(/\n\n+/).map(function(p){ return '<p>' + esc(p) + '</p>'; }).join('') + '<p class="src">Ur kursplanen' + (pdfs.length > 1 ? ' för ' + esc(pdfs[0].label.replace(/^Kursplan\s*/, '')) : '') + '.</p>'
                        : '<p class="src">Texten kunde inte hämtas just nu – öppna kursplanen för att läsa om kursens innehåll.</p>';
    });
  }

  /* Gör rutorna i ett block klickbara. Länkar och knappar inuti rutan fungerar som vanligt. */
  function bind(root, sel, get){
    if (!root || root.__altkurs) return; root.__altkurs = 1;
    function hit(e){
      var card = e.target.closest(sel); if (!card || !root.contains(card)) return null;
      if (e.target.closest('a,input,select,textarea') || (e.target.closest('button') && e.target.closest('button') !== card)) return null;
      return card;
    }
    root.addEventListener('click', function(e){
      var card = hit(e); if (!card) return;
      var info = get(card); if (info) show(info, card);
    }, true);   // före blockets egen klickhantering, som kan rita om rutan
    root.addEventListener('keydown', function(e){
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = e.target.matches && e.target.matches(sel) ? e.target : null;
      if (!card || card.tagName === 'BUTTON') return;
      e.preventDefault(); var info = get(card); if (info) show(info, card);
    });
    /* Tangentbord + skärmläsare: markera rutorna när blocket ritas om */
    function mark(){ root.querySelectorAll(sel).forEach(function(c){ if (!c.hasAttribute('data-altkurs')) { c.setAttribute('data-altkurs', ''); if (c.tagName !== 'BUTTON') { c.tabIndex = 0; c.setAttribute('role', 'button'); } c.setAttribute('aria-haspopup', 'dialog'); } }); }
    mark(); new MutationObserver(mark).observe(root, { childList:true, subtree:true });
  }

  /* Länk till kursplanen för besökaren */
  function viewUrl(id){ id = String(id); return id.indexOf('sp:') === 0 ? KP_API + '/' + encodeURIComponent(id.slice(3)) : 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view'; }

  /* Kursplanens id ur en kursplanslänk: SharePoint (via API:t) ger "sp:<id>", Drive ger Drive-id:t */
  function idFrom(href){
    href = String(href || '');
    var s = href.match(/\/api\/kursplaner\/([^\/?#]+)/); if (s) return 'sp:' + decodeURIComponent(s[1]);
    var m = href.match(/\/d\/([^\/?#]+)/); return m ? m[1] : null;
  }

  window.ALTKurs = { bind:bind, show:show, idFrom:idFrom, innehall:innehall, _extract:extract, _lines:pageLines };
  document.dispatchEvent(new Event('altkurs-ready'));
})();
