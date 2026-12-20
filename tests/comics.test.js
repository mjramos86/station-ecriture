/* Bande dessinée, de bout en bout dans Chromium : saisie (Entrée / Tab), numérotation automatique,
   doubles pages, avertissements, autocomplétion, lecture de scripts dans plusieurs styles, exports.
   npm i playwright   puis   node tests/comics.test.js */
'use strict';
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('Installez playwright : npm i playwright'); process.exit(1); }

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

/* petits scripts écrits pour le test, dans les styles qu'on rencontre */
const STYLES = {
  // numéros de bulles, nom en majuscules, tabulation ; « PAGE ONE - THREE PANELS »
  numbered: `MY TITLE\nby Someone\n\nCHARACTER NOTES\n\nPAGE ONE - TWO PANELS\n\nPANEL ONE\nA quiet street at dawn. TOM walks his dog.\n\n1. TOM:\tMorning, Rex.\n\n2. CAPTION:\tSix in the morning.\n\nPANEL TWO\nThe dog stops dead.\n\n3. SFX (Bark):\tWOOF!\n\nLETTERING NOTE: Make the bark huge.\n\nPAGE TWO - SPLASH PAGE\n\nPANEL ONE\nThe sky is full of birds.\n\n1. TOM (OP):\tWhat on earth...\n`,
  // « Page One, Panel One » et « 1) Hero: »
  vertigo: `Page One\n\nPage One, Panel One\n\tClose on a boy.\n\n1) Someone (from off): Your turn!\n\nPage One, Panel Two\n\tWide shot.\n\n2) Hero: How come?\n3) Hero: Not fair.\n\nPage Two\n\nPage Two, Panel One\n\tPush in.\n\n1) Dad: Go on.\n`,
  // nom seul sur sa ligne, cases « 1- », doubles pages « Page 2- 3 »
  loose: `PAGE 1-\nThree panels.\n1- Ext. City- late day\nThe skyline.\n2- Ext. Street- Same\nPeople mill about.\nKutter\nThis is Kutter.\n\nYeah, hi.\nPage 2- 3\nDouble page spread\n1- The car stops.\nKutter\nHold on.\nSpx: boop\nPage 4-\n1- Close on the badge.\n`,
  // « PIC 1 », nom + tabulations, suite de page
  tabs: `PAGE ONE\n\nPic 1\nA grey building.\n\nCAPTION\t\t\tMY NEW HOME.\n\nPic 2\nINT. APARTMENT: FELL at the window.\n\nFELL\t\t\t\tCAN I MOVE IN TONIGHT?\n\nContinued over page\n\nPAGES TWO AND THREE\n\nPic 1\nA huge spread.\n\nPAGE THREE\n\nPic 2\nStill the spread.\n\nPAGE FOUR\n\nPic 1\nThe end.\n`,
};

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let n = 0;
  const t = async (name, fn) => { await fn(); n++; console.log('✓ ' + name); };
  const blocks = () => page.evaluate(() => { SE.editor.decorate(); return SE.editor.blocks().map(b => ({ el: b.className.replace(/\s*is-current/, '').replace('bd-', ''), label: b.dataset.label || '', n: b.dataset.n || '', warn: b.dataset.warn || '', side: b.dataset.side || '', kind: b.dataset.kind || '', text: b.textContent })); });
  const parse = (text, lang) => page.evaluate(([t, l]) => {
    const r = SE.comics.parse(t);
    const d = document.createElement('div'); d.innerHTML = r.html;
    const bl = Array.from(d.children);
    const a = SE.comics.analyse(bl, l || 'en');
    return { title: r.meta.title, pages: a.pageCount, headers: a.pages.length, panels: a.panels, balloons: a.balloons, sfx: a.sfx, perPage: a.pages.map(p => p.panels.length), list: bl.map(b => b.className.replace('bd-', '') + '|' + b.textContent) };
  }, [text, lang]);

  await page.goto(url);
  await page.waitForFunction(() => document.body.classList.contains('ready'));

  await t('accueil : le mode Bande dessinée est proposé', async () => {
    await page.waitForSelector('.mode-card >> text=Bande dessinée');
  });

  await t('nouveau projet : planche, cases et bulles numérotées automatiquement', async () => {
    await page.evaluate(async () => { const p = SE.projects.create('bd', 'Essai BD'); await SE.projects.persist(p); await SE.app.openProject(p.id); });
    const b = await blocks();
    const pg = b.find(x => x.el === 'page');
    assert.strictEqual(pg.label, 'PLANCHE 1 (3 CASES)');
    assert.strictEqual(pg.side, 'droite');
    assert.deepStrictEqual(b.filter(x => x.el === 'panel').map(x => x.label), ['CASE 1', 'CASE 2', 'CASE 3']);
    assert.deepStrictEqual(b.filter(x => x.el === 'dial').map(x => x.n), ['1', '2', '3', '4']);
    assert.strictEqual(b.find(x => x.text === 'KRAAAK').kind, 'sfx');
  });

  await t('Entrée / Tab : case → description → qui parle → bulle ; ligne vide = case suivante', async () => {
    await page.evaluate(() => { const ed = SE.editor.ed; SE.editor.caretTo(ed.lastElementChild, true); ed.focus(); });
    await page.keyboard.press('Enter');          // bulle → qui parle
    await page.keyboard.press('Enter');          // vide → case
    await page.keyboard.press('Enter');          // case → description
    await page.keyboard.type('Maya saute.');
    await page.keyboard.press('Enter');          // → qui parle
    await page.keyboard.type('ma');
    await page.waitForFunction(() => SE.editor.ac && SE.editor.ac.items.includes('Maya'));
    await page.keyboard.press('Tab');
    await page.keyboard.type(' (pe');
    await page.waitForFunction(() => SE.editor.ac && SE.editor.ac.items[0] === 'Maya (PENSÉE)');
    await page.keyboard.press('Enter');          // accepte → bulle
    await page.keyboard.type('Je vole.');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');          // → case
    await page.keyboard.press('Tab');            // case → planche
    await page.keyboard.type('double page');
    await page.keyboard.press('Enter');          // → case
    await page.keyboard.press('Enter');          // → description
    await page.keyboard.type('Planche');         // seul + Entrée → nouvelle planche
    await page.keyboard.press('Enter');
    const b = await blocks();
    const tail = b.slice(-8).map(x => [x.el, x.label || x.n, x.text].join('|'));
    assert.deepStrictEqual(tail, [
      'panel|CASE 4|', 'desc||Maya saute.', 'char||Maya (PENSÉE)', 'dial|5|Je vole.',
      'page|PLANCHES 2–3 (1 CASE)|double page', 'panel|CASE 1|', 'page|PLANCHE 4 (1 CASE)|', 'panel|CASE 1|',
    ]);
  });

  await t('les attributs recopiés par Entrée ne restent pas sur le mauvais bloc', async () => {
    const b = await blocks();
    b.filter(x => x.el === 'char' || x.el === 'desc' || x.el === 'panel').forEach(x => assert.strictEqual(x.n, '', JSON.stringify(x)));
    b.filter(x => x.el === 'page' && x.text === 'double page').forEach(x => assert.strictEqual(x.side, ''));
  });

  await t('avertissements : bulle trop longue, case trop chargée', async () => {
    await page.evaluate(() => { SE.editor.caretTo(SE.editor.ed.lastElementChild, true); });
    await page.keyboard.press('Enter');
    await page.keyboard.type('TOM');            // majuscules en description + Entrée → qui parle
    await page.keyboard.press('Enter');
    await page.keyboard.type('un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt vingt-et-un vingt-deux vingt-trois vingt-quatre vingt-cinq vingt-six');
    const b = await blocks();
    const last = b[b.length - 1];
    assert.strictEqual(last.el, 'dial');
    assert.strictEqual(b[b.length - 2].el, 'char');
    assert.ok(/mots/.test(last.warn), last.warn);
  });

  await t('libellés anglais : PAGE ONE · PANEL TWO', async () => {
    await page.evaluate(() => { SE.app.project.meta.bdLang = 'en'; SE.editor.decorate(); });
    const b = await blocks();
    assert.strictEqual(b.find(x => x.el === 'page').label, 'PAGE ONE (FOUR PANELS)');
    assert.ok(b.some(x => x.label === 'PAGES TWO–THREE (ONE PANEL)'));
    assert.strictEqual(b.filter(x => x.el === 'panel')[1].label, 'PANEL TWO');
    await page.evaluate(() => { SE.app.project.meta.bdLang = 'fr'; SE.editor.decorate(); });
  });

  await t('plan : déplacer une planche renumérote tout', async () => {
    const before = await page.evaluate(() => SE.MODES.bd.outline(SE.editor.blocks()).filter(x => x.level === 1).map(x => String(x.num)));
    assert.deepStrictEqual(before, ['1', '2–3', '4']);
    await page.evaluate(() => { const items = SE.MODES.bd.outline(SE.editor.blocks()); SE.editor.moveSection(items.find(x => x.level === 1 && x.num === 4), -1); SE.editor.decorate(); });
    const b = await blocks();
    assert.deepStrictEqual(b.filter(x => x.el === 'page').map(x => x.label.replace(/ \(.*/, '')), ['PLANCHE 1', 'PLANCHE 2', 'PLANCHES 3–4']);
    const tab = await page.textContent('.nav-tabs');
    assert.ok(/Planches/.test(tab));
  });

  await t('statistiques : planches, cases, bulles, objectif', async () => {
    await page.evaluate(() => { SE.app.project.meta.bdPages = 22; SE.editor.status(); });
    const st = await page.textContent('#st-est');
    assert.ok(/^4 \/ 22 planches · \d+ cases · \d+ bulles$/.test(st), st);
  });

  await t('lecture : style « 1. TOM: » avec en-têtes « PAGE ONE - TWO PANELS »', async () => {
    const r = await parse(STYLES.numbered);
    assert.strictEqual(r.pages, 2);
    assert.deepStrictEqual(r.perPage, [2, 1]);
    assert.strictEqual(r.balloons, 3);
    assert.strictEqual(r.sfx, 1);
    assert.ok(r.list.includes('char|TOM (OP)'));
    assert.ok(r.list.includes('note|LETTERING NOTE : Make the bark huge.'));
    assert.ok(r.list.includes('head|CHARACTER NOTES'));
    assert.ok(r.list.includes('page|SPLASH PAGE'));
    assert.strictEqual(r.title, 'MY TITLE');
  });

  await t('lecture : style « Page One, Panel One » / « 1) Hero: »', async () => {
    const r = await parse(STYLES.vertigo);
    assert.strictEqual(r.pages, 2);
    assert.deepStrictEqual(r.perPage, [2, 1]);
    assert.deepStrictEqual(r.list.filter(x => /^char/.test(x)), ['char|Someone (from off)', 'char|Hero', 'char|Hero', 'char|Dad']);
  });

  await t('lecture : nom seul sur sa ligne, cases « 1- », double page « Page 2- 3 »', async () => {
    const r = await parse(STYLES.loose);
    assert.strictEqual(r.pages, 4);
    assert.strictEqual(r.headers, 3);
    assert.deepStrictEqual(r.perPage, [2, 1, 1]);
    assert.ok(r.list.includes('dial|This is Kutter.') && r.list.includes('dial|Yeah, hi.'));
    assert.ok(r.list.includes('char|Spx') && r.list.includes('dial|boop'));
    assert.strictEqual(r.sfx, 1);
  });

  await t('lecture : « Pic », tabulations, « PAGES TWO AND THREE » puis « PAGE THREE » (suite)', async () => {
    const r = await parse(STYLES.tabs);
    assert.strictEqual(r.pages, 4);
    assert.strictEqual(r.headers, 3);
    assert.deepStrictEqual(r.perPage, [2, 2, 1]);
    assert.ok(r.list.includes('desc|INT. APARTMENT: FELL at the window.'), 'un en-tête de lieu n’est pas un personnage');
    assert.ok(r.list.includes('char|FELL') && r.list.includes('dial|CAN I MOVE IN TONIGHT?'));
    assert.ok(!r.list.some(x => /Continued/.test(x)));
  });

  await t('coller un script en texte le met en forme', async () => {
    await page.evaluate(() => { SE.editor.caretTo(SE.editor.ed.lastElementChild, true); SE.editor.ed.focus(); });
    await page.evaluate((txt) => {
      const dt = new DataTransfer(); dt.setData('text/plain', txt);
      SE.editor.ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, STYLES.vertigo);
    const b = await blocks();
    assert.ok(b.some(x => x.el === 'char' && x.text === 'Dad'));
    assert.strictEqual(b.filter(x => x.el === 'page').length, 5);
  });

  await t('importer un .txt de script crée un projet BD', async () => {
    const r = await page.evaluate(async (txt) => { const res = await SE.exporter.importFile(new File([txt], 'mon-script.txt'), null); return { mode: res.project.mode, title: res.project.title }; }, STYLES.numbered);
    assert.deepStrictEqual(r, { mode: 'bd', title: 'MY TITLE' });
  });

  await t('exports : script complet, script de lettrage, page de titre', async () => {
    const r = await page.evaluate((txt) => {
      const p = SE.projects.create('bd', 'Rex');
      const doc = p.items[SE.projects.flatDocs(p)[0]];
      doc.content = SE.comics.parse(txt).html;
      p.meta.bdLang = 'en'; p.meta.author = 'A. Writer'; p.meta.bdFormat = '2-page script';
      return { html: SE.exporter.fullHTML(p, { titlePage: true }), full: SE.exporter.toText(p, { titlePage: true }, false), letter: SE.exporter.toText(p, { titlePage: true, lettering: true }, false) };
    }, STYLES.numbered);
    assert.ok(r.html.includes('data-label="PAGE ONE (TWO PANELS)"'));
    assert.ok(r.html.includes('class="ms bd"'));
    assert.ok(/by A\. Writer/.test(r.html));
    assert.ok(r.full.includes('PANEL ONE\nA quiet street at dawn. TOM walks his dog.\n1. TOM:\tMorning, Rex.'));
    assert.ok(r.letter.includes('LETTERING SCRIPT'));
    assert.ok(r.letter.includes('1. TOM:\tMorning, Rex.\n2. CAPTION:\tSix in the morning.'));
    assert.ok(!r.letter.includes('A quiet street'), 'pas de descriptions dans le script de lettrage');
    assert.ok(r.letter.includes('PAGE TWO (ONE PANEL) — SPLASH PAGE'));
    assert.ok(r.letter.includes('1. TOM (OP):\tWhat on earth...'), 'les bulles repartent à 1 à chaque page');
  });

  await t('persistance : numérotation recalculée après rechargement', async () => {
    const id = await page.evaluate(async () => { SE.app.flush(); await SE.app.persist(); return SE.app.project.id; });
    await page.reload();
    await page.waitForFunction(() => document.body.classList.contains('ready') && SE.app.project);
    assert.strictEqual(await page.evaluate(() => SE.app.project.id), id);
    const b = await blocks();
    assert.strictEqual(b.find(x => x.el === 'page').label.replace(/ \(.*/, ''), 'PLANCHE 1');
  });

  assert.deepStrictEqual(errors, []);
  console.log(`\n${n} tests réussis.`);
  await browser.close(); server.close();
})().catch(async (e) => { console.error(e); process.exit(1); });
