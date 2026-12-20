/* Bande dessinée (script de comics) : planches, cases, descriptions, bulles numérotées.
   - numérotation automatique : planches (doubles pages comprises), cases par planche, bulles par planche
   - libellés en français (PLANCHE 1 · CASE 2) ou en anglais (PAGE ONE · PANEL TWO)
   - avertissements : bulle trop longue, case trop chargée, planche avec trop de cases
   - lecture d'un script en texte (PAGE ONE / PANEL 1 / 1. TOM: …) et exports (script complet, script de lettrage) */
(function () {
  'use strict';
  const NS = window.SE;
  const esc = NS.esc;

  /* seuils d'avertissement (conventions usuelles du lettrage) */
  const LIMITS = { balloonWords: 25, panelBalloons: 4, panelWords: 50, pagePanels: 7 };

  const EL = { page: 'bd-page', panel: 'bd-panel', desc: 'bd-desc', char: 'bd-char', dial: 'bd-dial', note: 'bd-note', head: 'bd-head' };
  const CLS2EL = Object.fromEntries(Object.entries(EL).map(([k, v]) => [v, k]));
  const elOf = (b) => { for (const c of b.classList) if (CLS2EL[c]) return CLS2EL[c]; return null; };

  /* ---------- nombres en toutes lettres (anglais) ---------- */
  const ONES = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
  const TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
  function words(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    return String(n);
  }
  const WORD_NUM = {};
  for (let i = 0; i < 100; i++) WORD_NUM[words(i)] = i;
  Object.assign(WORD_NUM, { UN: 1, UNE: 1, DEUX: 2, TROIS: 3, QUATRE: 4, CINQ: 5, SIX: 6, SEPT: 7, HUIT: 8, NEUF: 9, DIX: 10 });
  const toNum = (s) => { s = String(s || '').trim().toUpperCase(); if (/^\d+$/.test(s)) return +s; return WORD_NUM[s] != null ? WORD_NUM[s] : null; };

  /* ---------- types de texte (qui « parle ») ---------- */
  const SPEAKERS = [
    'CAPTION', 'RÉCITATIF', 'SFX', 'ONOMATOPÉE', 'TITLE', 'TITRE', 'CREDITS', 'CRÉDITS', 'SIGN', 'PANNEAU', 'NARRATOR', 'NARRATEUR',
  ];
  const MODIFIERS = ['(OP)', '(HC)', '(OFF)', '(THOUGHT)', '(PENSÉE)', '(WHISPER)', '(CHUCHOTÉ)', '(SMALL)', '(PETIT)', '(BURST)', '(CRI)', '(ELECTRONIC)', '(RADIO)', '(TÉLÉPHONE)', '(CONT’D)', '(SUITE)'];
  function kindOf(name) {
    const n = NS.norm(name).toUpperCase();
    if (/^(SFX|SPX|FX|ONOMATOPEE|BRUIT|SON)\b/.test(n)) return 'sfx';
    if (/^(CAP(TION)?|RECITATIF|NARRAT(OR|EUR|ION)|TITLE|TITRE|CREDITS?|SIGN|PANNEAU|BANNER|ENCART)\b/.test(n) || /\bCAP(TION)?\b|\bRECITATIF\b/.test(n)) return 'cap';
    return 'dial';
  }
  /** personnages réels (pas les récitatifs, onomatopées…) */
  const isPerson = (name) => kindOf(name) === 'dial' && !/^(FROM|VOICE|VOIX|OFF|HC)\b/i.test(name.trim());

  /* ---------- langue des libellés ---------- */
  const langOf = (p) => (p && p.meta && p.meta.bdLang) || 'fr';
  const LABELS = {
    fr: {
      page: (a, b) => b > a ? `PLANCHES ${a}–${b}` : `PLANCHE ${a}`,
      count: (n) => `${n} CASE${n > 1 ? 'S' : ''}`,
      panel: (n) => `CASE ${n}`,
      side: { d: 'droite', g: 'gauche' },
    },
    en: {
      page: (a, b) => b > a ? `PAGES ${words(a)}–${words(b)}` : `PAGE ${words(a)}`,
      count: (n) => `${words(n)} PANEL${n > 1 ? 'S' : ''}`,
      panel: (n) => `PANEL ${words(n)}`,
      side: { d: 'right', g: 'left' },
    },
  };
  const isSpread = (t) => /\b(double|spread|deux pages|two pages|2 pages|pages?\s*\d+\s*[-–—]\s*\d+)\b/i.test(t || '');

  /**
   * Analyse des blocs : planches, cases, bulles (numéros, compteurs, avertissements).
   * Renvoie { pages: [{el, start, end, panels: [...], balloons, words}], panels, balloons, words, items: Map(el → info) }
   */
  function analyse(blocks, lang) {
    const L = LABELS[lang] || LABELS.fr;
    const res = { pages: [], panels: 0, balloons: 0, words: 0, sfx: 0, info: new Map() };
    let pageNo = 0, page = null, panel = null, n = 0, speaker = '', kind = 'dial';
    blocks.forEach(b => {
      const el = elOf(b);
      const text = b.textContent.replace(/\u00A0/g, ' ').trim();
      if (el === 'page') {
        const span = isSpread(text) ? 2 : 1;
        page = { el: b, start: pageNo + 1, end: pageNo + span, panels: [], balloons: 0, words: 0, text };
        pageNo += span;
        res.pages.push(page);
        panel = null; n = 0; speaker = ''; kind = 'dial';
      } else if (el === 'panel') {
        panel = { el: b, num: page ? page.panels.length + 1 : 0, balloons: 0, words: 0, text, page };
        if (page) page.panels.push(panel);
        res.panels++;
        speaker = ''; kind = 'dial';
      } else if (el === 'char') {
        speaker = text; kind = kindOf(text);
        res.info.set(b, { kind });
      } else if (el === 'dial') {
        n++;
        const w = NS.countWords(text);
        res.info.set(b, { n, kind, words: w, speaker });
        if (kind === 'sfx') { res.sfx++; return; }
        res.balloons++; res.words += w;
        if (panel) { panel.balloons++; panel.words += w; }
        if (page) { page.balloons++; page.words += w; }
      } else if (el === 'desc' || el === 'note' || el === 'head') {
        // une description entre deux bulles ne coupe pas la numérotation, mais change d'interlocuteur
        if (el !== 'note') { speaker = ''; kind = 'dial'; }
      }
    });
    res.pageCount = pageNo;
    res.L = L;
    return res;
  }

  const ATTRS = { page: ['label', 'side', 'warn'], panel: ['label', 'warn'], char: ['kind'], dial: ['n', 'kind', 'warn'] };
  /** pose les numéros et libellés (attributs data-*) sur les blocs de l'éditeur */
  function decorate(blocks, project) {
    const a = analyse(blocks, langOf(project));
    const L = a.L;
    const set = (el, k, v) => { if (v == null || v === '') { if (el.hasAttribute('data-' + k)) el.removeAttribute('data-' + k); } else if (el.getAttribute('data-' + k) !== String(v)) el.setAttribute('data-' + k, v); };
    a.pages.forEach(pg => {
      const n = pg.panels.length;
      set(pg.el, 'label', L.page(pg.start, pg.end) + (n ? ` (${L.count(n)})` : ''));
      set(pg.el, 'side', pg.end > pg.start ? '' : L.side[pg.start % 2 ? 'd' : 'g']);
      set(pg.el, 'warn', n > LIMITS.pagePanels ? `${n} cases` : '');
      pg.panels.forEach(pn => {
        set(pn.el, 'label', L.panel(pn.num));
        const warn = [];
        if (pn.balloons > LIMITS.panelBalloons) warn.push(`${pn.balloons} bulles`);
        if (pn.words > LIMITS.panelWords) warn.push(`${pn.words} mots`);
        set(pn.el, 'warn', warn.join(' · '));
      });
    });
    blocks.forEach(b => {
      const el = elOf(b);
      if (el === 'panel' && !a.pages.some(pg => pg.panels.some(pn => pn.el === b))) { set(b, 'label', L.panel(1).replace(/\S+$/, '?')); set(b, 'warn', ''); }
      if (el === 'char') set(b, 'kind', (a.info.get(b) || {}).kind);
      if (el === 'dial') {
        const i = a.info.get(b) || {};
        set(b, 'n', i.n);
        set(b, 'kind', i.kind);
        set(b, 'warn', i.kind !== 'sfx' && i.words > LIMITS.balloonWords ? `${i.words} mots` : '');
      }
      // Entrée recopie les attributs du bloc précédent : on retire ceux qui n'ont pas lieu d'être
      const keep = ATTRS[el] || [];
      ['label', 'n', 'kind', 'warn', 'side'].forEach(k => { if (!keep.includes(k) && b.hasAttribute('data-' + k)) b.removeAttribute('data-' + k); });
    });
    return a;
  }
  /** même chose sur du HTML stocké (exports, documents non ouverts) */
  function decorateHTML(html, project) {
    const d = document.createElement('div');
    d.innerHTML = html || '';
    decorate(Array.from(d.children), project);
    // planche / case sans texte : pas de « <br> » (sinon le tiret du libellé s'affiche à l'export)
    d.querySelectorAll('.bd-page, .bd-panel').forEach(x => { if (!x.textContent.trim()) x.innerHTML = ''; });
    return d.innerHTML;
  }

  /* ---------- plan (panneau « Planches ») ---------- */
  function outline(blocks) {
    const p = NS.app && NS.app.project;
    const a = analyse(blocks, langOf(p));
    const out = [];
    a.pages.forEach(pg => {
      const n = pg.panels.length;
      out.push({ level: 1, el: pg.el, num: pg.end > pg.start ? `${pg.start}–${pg.end}` : pg.start,
        label: (langOf(p) === 'en' ? 'Page' : 'Planche') + (pg.text ? ' — ' + pg.text : '') + ` · ${n} case${n > 1 ? 's' : ''}` + (pg.balloons ? `, ${pg.balloons} bulle${pg.balloons > 1 ? 's' : ''}` : '') });
      pg.panels.forEach(pn => {
        let nx = pn.el.nextElementSibling;
        while (nx && elOf(nx) !== 'desc' && elOf(nx) !== 'panel' && elOf(nx) !== 'page') nx = nx.nextElementSibling;
        const ex = nx && elOf(nx) === 'desc' ? nx.textContent.trim().slice(0, 48) : '';
        out.push({ level: 2, el: pn.el, label: `Case ${pn.num}` + (pn.text ? ' · ' + pn.text : '') + (ex ? ' — ' + ex : '') });
      });
    });
    return out;
  }

  /* ---------- estimation (barre d'état, widget) ---------- */
  function estimate(blocks) {
    const p = NS.app && NS.app.project;
    const a = analyse(blocks, langOf(p));
    const target = +(p && p.meta && p.meta.bdPages) || 0;
    return {
      words: NS.countWords(blocks.map(b => b.textContent).join(' ')), pages: a.pageCount, panels: a.panels, balloons: a.balloons, target,
      label: `${a.pageCount}${target ? ' / ' + target : ''} planche${a.pageCount > 1 ? 's' : ''} · ${a.panels} case${a.panels > 1 ? 's' : ''} · ${a.balloons} bulle${a.balloons > 1 ? 's' : ''}`,
    };
  }

  /* ---------- autocomplétion ---------- */
  function complete(el, text, ed) {
    if (el !== 'char') return null;
    const q = NS.norm(text.trim());
    const paren = /^(.*?)\s*\(([^)]*)$/.exec(text);
    if (paren) { // « TOM (wh » → modificateurs
      const t = NS.norm('(' + paren[2]);
      return MODIFIERS.filter(m => NS.norm(m).startsWith(t) && NS.norm(m) !== t).map(m => paren[1].trim() + ' ' + m);
    }
    if (!q) return null;
    const names = (ed.characters || []).concat(SPEAKERS, ['CAP – ']);
    const seen = new Set();
    return names.filter(n => { const k = NS.norm(n); if (seen.has(k) || !k.startsWith(q) || k === q) return false; seen.add(k); return true; }).slice(0, 8);
  }

  /* ---------- lecture d'un script en texte ---------- */
  const PAGE_RE = /^\s*(PAGES?|PLANCHES?)\s+(\d+|[A-Z]+(?:-[A-Z]+)?)\b(.*)$/i;
  /** « 12 » → [12] ; « TWENTY-TWO » → [22] ; « TWO-THREE » → [2, 3] ; sinon null */
  const pageNums = (tok) => {
    if (toNum(tok) != null) return [toNum(tok), null];
    const p = String(tok).split('-');
    return p.length === 2 && toNum(p[0]) != null && toNum(p[1]) != null ? [toNum(p[0]), toNum(p[1])] : null;
  };
  const PANEL_RE = /^\s*(?:PAGE\s+[\w-]+\s*,\s*)?(?:PANEL|CASE|VIGNETTE|PIC)\s+(\d+|[A-Z]+(?:-[A-Z]+)?)\b[\s.:;,–—-]*(.*)$/i;
  const NAMED_PANEL_RE = /^\s*([A-Z][A-Z ]{0,30}\bPANEL)\s*[:.–—-]\s*(.*)$/; // « BIG SPLASH PANEL: … »
  const NOTE_RE = /^\s*((?:ART|LETTERING|LETTERER|COLOU?R(?:IST)?|EDITOR|EDITORIAL|DESSIN|LETTRAGE|COULEUR)?\s*NOTES?)\s*[:–—-]\s*(.*)$/i;
  const HEAD_RE = /^\s*(CHARACTER NOTES|ART NOTES|NOTES SUR LES PERSONNAGES|NOTES POUR LE DESSIN|PERSONNAGES|CAST)\s*:?\s*$/i;
  const DATE_RE = /^\s*((January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}|\d{1,2}\s+(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\s+\d{4})\s*$/i; // pieds de page de PDF
  const SKIP_RE = /^\s*(\(\(\s*more\s*\)\)|continued over( page)?|\(?suite page suivante\)?|.*\bCONTINUED\b\s*$|-\s*end\s*-|\(?end of (page|issue)\)?|\(?fin\)?)\s*$/i;
  // « 1. TOM: … », « 1) Hero: … », « 4 LONNIE:\t… », « 2. CAP – TOM:\t… »
  const NUM_BALLOON_RE = /^\s*\d{1,3}\s*[.)]?\s+([^:\t]{1,40}?)\s*(?::|\t+)\s*(.*)$/;
  // « CAPTION\tMY NEW HOME », « TOM: Bonjour », « Jackie Caption:   Now… »
  const BALLOON_RE = /^\s*([A-ZÀ-Ý][\w’'.\-/ ()À-ÿ]{0,38}?)\s*(?::\s+|:$|\t+| {3,})\s*(.*)$/;

  const looksName = (s) => {
    const t = s.replace(/\s*\(.*?\)\s*/g, ' ').replace(/[–—-]/g, ' ').trim();
    if (!t || t.length > 32 || /[.!?,;]$/.test(t) || /^(INT|EXT|EST|I\/E)\b\.?/i.test(t)) return false;
    const w = t.split(/\s+/);
    if (w.length > 4) return false;
    return t === t.toUpperCase() || w.every(x => /^[A-ZÀ-Ý0-9]/.test(x)) || /\bCAP(TION)?\b|\bSFX\b/i.test(t);
  };

  /** texte → { html, meta: { title } } */
  function parse(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\f/g, '\n').split('\n');
    const out = [];
    const meta = {};
    let inPages = false, last = null, speechMode = false, sawPanel = false, lastPage = null;
    const push = (el, s) => { out.push({ el, text: s || '' }); last = out[out.length - 1]; return last; };
    const balloon = (who, what) => {
      push('char', who.replace(/\s+/g, ' ').trim());
      if (what) push('dial', what.trim());
      else last = { el: 'dial-pending' };
    };
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const line = raw.replace(/\u00A0/g, ' ').replace(/\s+$/, '');
      const t = line.trim();
      if (!t) { if (last && last.el === 'desc') last.closed = true; if (last && last.el === 'dial') last.closed = true; continue; }
      if (SKIP_RE.test(t) || (inPages && DATE_RE.test(t))) continue;
      let m;
      if ((m = PANEL_RE.exec(t)) && toNum(m[1]) != null) {
        push('panel', '');
        sawPanel = true; speechMode = false;
        if (m[2]) push('desc', m[2]);
        continue;
      }
      if ((m = PAGE_RE.exec(t)) && pageNums(m[2]) && !/^\s*,?\s*panel\b/i.test(m[3])) {
        let [a1, b1] = pageNums(m[2]);
        let rest = m[3].replace(/\s{3,}.*$/, ''); // en-têtes de PDF : « Page 1 (Four panels)      Darkness #6 »
        const r2 = /^\s*(?:[-–—&]|AND\b|ET\b|TO\b|À\b)\s*(\d+|[A-Z]+(?:-[A-Z]+)?)\b(.*)$/i.exec(rest);
        if (b1 == null && r2 && toNum(r2[1]) != null && !/^\s*(panels?|cases?|pics?|vignettes?)\b/i.test(r2[2])) { b1 = toNum(r2[1]); rest = r2[2]; }
        rest = rest.replace(/\(?\s*\b(\w+|\d+)\s+(panels?|cases?|pics?|vignettes?)\b\s*\)?/i, '').replace(/^[\s:.,–—-]+|[\s:.,–—-]+$/g, '').trim();
        if (/^continued\b/i.test(rest)) continue;
        if (lastPage && a1 <= lastPage.end && a1 >= lastPage.start) { // « PAGE EIGHTEEN » après « PAGES SEVENTEEN AND EIGHTEEN », « Page 22, SPLASH »
          if (rest) lastPage.ref.text = (lastPage.ref.text ? lastPage.ref.text + ' · ' : '') + rest;
          continue;
        }
        const spread = b1 != null && b1 > a1;
        if (spread && !isSpread(rest)) rest = (rest ? rest + ' · ' : '') + 'double page';
        const ref = push('page', rest);
        lastPage = { start: a1, end: spread ? b1 : a1, ref };
        inPages = true; speechMode = false; sawPanel = false;
        continue;
      }
      if ((m = NAMED_PANEL_RE.exec(t))) { push('panel', m[1].replace(/\s*PANEL$/, '').trim().toLowerCase()); if (m[2]) push('desc', m[2]); speechMode = false; continue; }
      if (HEAD_RE.test(t)) { push('head', t.replace(/:$/, '')); speechMode = false; continue; }
      if ((m = NOTE_RE.exec(t))) { push('note', (m[1].trim().toUpperCase() !== 'NOTE' ? m[1].trim() + ' : ' : '') + m[2]); continue; }
      // ligne de suite (indentée) d'une bulle ou d'une description
      if (/^(\t| {2,})/.test(raw) && last && (last.el === 'dial' || last.el === 'desc' || last.el === 'note') && !last.closed && !NUM_BALLOON_RE.test(t) && !(BALLOON_RE.test(t) && /\t| {3,}/.test(t))) { last.text += (last.el === 'dial' && /^\t/.test(raw) ? '\n' : ' ') + t; continue; }
      if (inPages) {
        if ((m = NUM_BALLOON_RE.exec(t)) && looksName(m[1])) { balloon(m[1], m[2]); speechMode = false; continue; }
        // « 1- Ext. City- late day » : case numérotée (Powers)
        if ((m = /^\s*(\d{1,2})\s*[-–)]\s+(.*)$/.exec(t))) { push('panel', ''); sawPanel = true; push('desc', m[2]); speechMode = false; continue; }
        if ((m = BALLOON_RE.exec(t)) && looksName(m[1]) && (m[2] || /:\s*$/.test(t))) { balloon(m[1].replace(/:$/, ''), m[2]); speechMode = false; continue; }
        // nom seul sur sa ligne, puis les répliques (Powers)
        if (looksName(t) && t.split(/\s+/).length <= 3 && t.length <= 24 && /[A-Za-zÀ-ÿ]/.test(t) && (t === t.toUpperCase() || sawPanel) && i + 1 < lines.length && lines[i + 1].trim() && !PANEL_RE.test(lines[i + 1]) && !/^\s*\d{1,2}\s*[-–)]\s/.test(lines[i + 1]) && !/^no dialogue/i.test(t)) {
          push('char', t); speechMode = true; continue;
        }
        if (speechMode) { push('dial', t); continue; }
        if (last && last.el === 'dial-pending') { push('dial', t); continue; }
        if (last && last.el === 'desc' && !last.closed) { last.text += ' ' + t; continue; }
        push('desc', t);
      } else {
        if (!meta.title) meta.title = t;
        if (last && last.el === 'desc' && !last.closed && t.length > 60) { last.text += ' ' + t; continue; }
        if (t === t.toUpperCase() && t.length < 60 && /[A-ZÀ-Ý]{3}/.test(t)) push('head', t);
        else push('desc', t);
      }
    }
    const html = out.filter(o => EL[o.el]).map(o => `<p class="${EL[o.el]}">${o.text ? esc(o.text).replace(/\n/g, '<br>') : '<br>'}</p>`).join('');
    return { html: html || `<p class="${EL.page}"><br></p>`, meta };
  }
  /** le texte ressemble-t-il à un script de BD ? */
  const looksLikeScript = (text) => /^\s*(PAGES?|PLANCHES?)\s+(ONE|UNE?|1)\b/im.test(text) && /^\s*(?:PAGE\s+\w+,\s*)?(PANEL|CASE|PIC)\s+(ONE|1)\b|^\s*1\s*[-–)]\s/im.test(text);

  /* ---------- exports texte ---------- */
  /** opts.lettering : script de lettrage (en-têtes + bulles seulement) ; opts.md : Markdown */
  function toText(html, project, opts) {
    opts = opts || {};
    const d = document.createElement('div');
    d.innerHTML = html || '';
    d.querySelectorAll('.anno').forEach(a => a.replaceWith(...a.childNodes));
    d.querySelectorAll('br').forEach(x => x.replaceWith('\n'));
    const blocks = Array.from(d.children);
    decorate(blocks, project);
    const out = [];
    let who = '';
    blocks.forEach(b => {
      const el = elOf(b), t = b.textContent.replace(/\u00A0|\u202F/g, ' ').trim();
      if (el === 'page') { out.push('', '', (opts.md ? '## ' : '') + b.dataset.label + (t ? ' — ' + t : ''), ''); who = ''; }
      else if (el === 'panel') { out.push('', (opts.md ? '### ' : '') + b.dataset.label + (t ? ' — ' + t : '')); who = ''; }
      else if (el === 'desc') { if (!opts.lettering) out.push(t); who = ''; }
      else if (el === 'note') { if (!opts.lettering || /lettr|letter/i.test(t)) out.push(opts.md ? `> ${t}` : `[${t}]`); }
      else if (el === 'head') { if (!opts.lettering) out.push('', (opts.md ? '## ' : '') + t.toUpperCase(), ''); }
      else if (el === 'char') who = t.toUpperCase();
      else if (el === 'dial') out.push(`${b.dataset.n}. ${who || '?'}:\t${b.textContent.replace(/\u00A0|\u202F/g, ' ').trim().replace(/\n/g, '\n\t')}`);
    });
    return out.join('\n').replace(/\n{4,}/g, '\n\n\n').trim();
  }

  /* ---------- styles d'export (PDF, HTML, Word) ---------- */
  const EXPORT_CSS = `
  .ms.bd{font:12pt/1.35 "Courier Prime","Courier New",Courier,monospace}
  .ms.bd p{text-align:left;text-indent:0;margin:0}
  .ms.bd .bd-page{font-weight:700;text-decoration:underline;margin:2.2em 0 .8em;text-transform:uppercase;page-break-after:avoid;break-after:avoid}
  .ms.bd .bd-page:before{content:attr(data-label)} .ms.bd .bd-page:not(:empty):before{content:attr(data-label) " — "}
  .ms.bd.pp .bd-page{page-break-before:always;break-before:page;margin-top:0}
  .ms.bd .bd-panel{font-weight:700;text-transform:uppercase;margin:1.3em 0 .3em;page-break-after:avoid;break-after:avoid}
  .ms.bd .bd-panel:before{content:attr(data-label)} .ms.bd .bd-panel:not(:empty):before{content:attr(data-label) " — "}
  .ms.bd .bd-desc{margin:.2em 0 .6em}
  .ms.bd .bd-char{float:left;clear:left;width:2in;padding-left:.5in;text-transform:uppercase;box-sizing:border-box}
  .ms.bd .bd-char:after{content:":"}
  .ms.bd .bd-dial{margin:0 0 .5em 2in;position:relative}
  .ms.bd .bd-dial:before{content:attr(data-n) ".";position:absolute;left:-2in}
  .ms.bd .bd-dial[data-kind=sfx]{font-weight:700}
  .ms.bd .bd-note{font-style:italic;margin:.4em 0 .6em;padding-left:.5in}
  .ms.bd .bd-head{font-weight:700;text-transform:uppercase;margin:1.6em 0 .6em}
  .ms.bd .title-page h1{text-transform:uppercase;font-size:16pt} .ms.bd .title-page .sub{margin-top:1em}`;

  /* ---------- le mode ---------- */
  const p = (cls, text) => `<p class="${cls}">${text}</p>`;
  NS.MODES.bd = {
    id: 'bd', name: 'Bande dessinée', icon: '💥',
    blurb: 'Script de BD / comics : planches et cases numérotées automatiquement, descriptions pour le dessin, bulles, récitatifs et onomatopées numérotés pour le lettrage. Doubles pages, avertissements, script de lettrage.',
    docKind: 'text', folderLabel: 'Tome / arc', docLabel: 'Numéro / chapitre',
    elements: [
      { id: 'page', label: 'Planche', tag: 'P', cls: EL.page, hint: 'numérotée automatiquement ; « splash », « double page »…' },
      { id: 'panel', label: 'Case', tag: 'P', cls: EL.panel, hint: 'taille ou cadrage (facultatif)' },
      { id: 'desc', label: 'Description', tag: 'P', cls: EL.desc },
      { id: 'char', label: 'Qui parle', tag: 'P', cls: EL.char, hint: 'TOM, RÉCITATIF, SFX…' },
      { id: 'dial', label: 'Bulle / texte', tag: 'P', cls: EL.dial },
      { id: 'note', label: 'Note dessin / lettrage', tag: 'P', cls: EL.note },
      { id: 'head', label: 'Section (notes)', tag: 'P', cls: EL.head, hint: 'NOTES SUR LES PERSONNAGES' },
    ],
    defaultEl: 'desc',
    enter: { page: 'panel', panel: 'desc', desc: 'char', char: 'dial', dial: 'char', note: 'desc', head: 'desc' },
    tab: { desc: 'char', char: 'desc', dial: 'char', panel: 'page', page: 'panel', note: 'desc', head: 'desc' },
    shiftTab: { char: 'desc', desc: 'panel', dial: 'char', panel: 'page', page: 'panel', note: 'desc', head: 'desc' },
    emptyEnter: { char: 'panel', dial: 'panel', desc: 'char' },
    characterEl: 'char', charCls: EL.char, lineCls: [EL.dial],
    smartOnEnter(el, text) {
      const t = text.trim();
      if (el === 'page' || el === 'panel') return null;
      let m;
      if ((m = /^(?:PAGES?|PLANCHES?)(?:\s+[\w–-]+)?\s*(?:[:–—-]\s*(.*))?$/i.exec(t)) && t.length < 40) return { el: 'page', text: m[1] || (/\d+\s*[-–]\s*\d+/.test(t) ? 'double page' : '') };
      if ((m = /^(?:PANEL|CASE|VIGNETTE)(?:\s+\w+)?\s*(?:[:–—-]\s*(.*))?$/i.exec(t)) && t.length < 40) return { el: 'panel', text: m[1] || '' };
      if (el === 'desc' && /^[A-ZÀ-ÝŒ][A-ZÀ-ÝŒ0-9 .’'\-–]{1,30}(\s\([^)]*\))?:?$/.test(t) && t === t.toUpperCase() && /[A-ZÀ-Ý]{2}/.test(t)) return { el: 'char', text: t.replace(/:$/, '') };
      return null;
    },
    outline,
    characters(blocks) {
      return blocks.filter(b => b.classList.contains(EL.char)).map(b => NS.modes.cleanName(b.textContent)).filter(n => n && isPerson(n));
    },
    isPerson,
    complete,
    decorate,
    estimate,
    template() {
      return {
        tree: [{ type: 'doc', title: 'Numéro 1', content: [
          p(EL.head, 'Notes pour le dessin'),
          p(EL.note, 'Ambiance : polar pluvieux, néons, beaucoup de noirs.'),
          p(EL.page, '<br>'),
          p(EL.panel, 'grande case'),
          p(EL.desc, 'EXT. TOITS DE LA VILLE – NUIT. La pluie tombe en rideaux. MAYA (17 ans, imperméable jaune) court sur une corniche, au bord du vide.'),
          p(EL.char, 'Récitatif'),
          p(EL.dial, 'Cette nuit-là, la ville a cessé de dormir.'),
          p(EL.panel, '<br>'),
          p(EL.desc, 'Gros plan sur Maya, essoufflée, qui jette un regard par-dessus son épaule.'),
          p(EL.char, 'Maya'),
          p(EL.dial, 'Ils sont encore là ?'),
          p(EL.char, 'Voix (HC)'),
          p(EL.dial, 'Toujours.'),
          p(EL.panel, '<br>'),
          p(EL.desc, 'Plan large : une silhouette immense se découpe sur la lune. Les tuiles se brisent sous son poids.'),
          p(EL.char, 'SFX'),
          p(EL.dial, 'KRAAAK'),
        ].join('') }],
        bible: [{ kind: 'personnage', name: 'Maya', role: 'Héroïne', text: '17 ans, imperméable jaune.' }],
      };
    },
  };

  /** textes de la page de titre selon la langue des libellés */
  const titleWords = (p) => langOf(p) === 'en' ? { by: 'by', lettering: 'LETTERING SCRIPT', locale: 'en-US' } : { by: 'par', lettering: 'SCRIPT DE LETTRAGE', locale: 'fr-CA' };

  NS.comics = { titleWords, analyse, decorate, decorateHTML, parse, looksLikeScript, toText, kindOf, words, LIMITS, EXPORT_CSS, langOf };
})();
