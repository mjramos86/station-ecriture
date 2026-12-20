/* Google Drive, de bout en bout dans Chromium, avec un faux Google (connexion simulée + API Drive en mémoire) :
   connexion, création du dossier, enregistrement, envoi automatique, chargement, conflit.
   npm i playwright   puis   node tests/drive.test.js */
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

/* ---------- faux Drive ---------- */
const drive = { files: {}, n: 0, calls: [] };
const newId = () => 'f' + (++drive.n);
const pick = (f) => ({ id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: f.modifiedTime, size: String((f.content || '').length), appProperties: f.appProperties, parents: f.parents, trashed: !!f.trashed });
function match(f, q) {
  if (!q) return true;
  return q.split(' and ').every(c => {
    c = c.trim();
    let m;
    if (c === 'trashed=false') return !f.trashed;
    if ((m = /^mimeType='(.+)'$/.exec(c))) return f.mimeType === m[1];
    if ((m = /^mimeType!='(.+)'$/.exec(c))) return f.mimeType !== m[1];
    if ((m = /^'(.+)' in parents$/.exec(c))) return (f.parents || []).includes(m[1]);
    if ((m = /^appProperties has \{ key='(\w+)' and value='(.*)' \}$/.exec(c))) return (f.appProperties || {})[m[1]] === m[2];
    throw new Error('requête inconnue : ' + c);
  });
}
function parseMultipart(body, ct) {
  const b = /boundary=(.+)$/.exec(ct)[1];
  const parts = body.split('--' + b).slice(1, -1).map(p => p.replace(/^\r\n/, '').split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, ''));
  return { meta: JSON.parse(parts[0]), content: parts[1] };
}
async function handle(route) {
  const req = route.request();
  const u = new URL(req.url());
  const auth = req.headers()['authorization'];
  drive.calls.push(req.method() + ' ' + u.pathname);
  const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', body: JSON.stringify(o) });
  if (auth !== 'Bearer jeton-test') return json({ error: { message: 'Invalid Credentials' } }, 401);
  const p = u.pathname.replace(/^\/(upload\/)?drive\/v3/, '');
  const now = () => new Date(Date.now() + drive.n).toISOString();
  if (p === '/about') return json({ user: { displayName: 'Autrice Test', emailAddress: 'test@example.com' } });
  if (p === '/files' && req.method() === 'GET') return json({ files: Object.values(drive.files).filter(f => match(f, u.searchParams.get('q'))).map(pick) });
  if (p === '/files' && req.method() === 'POST') {
    const id = newId();
    if (u.searchParams.get('uploadType') === 'multipart') {
      const { meta, content } = parseMultipart(req.postData(), req.headers()['content-type']);
      drive.files[id] = Object.assign({ id, modifiedTime: now() }, meta, { content });
    } else drive.files[id] = Object.assign({ id, modifiedTime: now(), parents: [] }, req.postDataJSON());
    return json(pick(drive.files[id]));
  }
  const m = /^\/files\/([^/]+)$/.exec(p);
  if (m) {
    const f = drive.files[m[1]];
    if (!f) return json({ error: { message: 'File not found' } }, 404);
    if (req.method() === 'PATCH') {
      const { meta, content } = parseMultipart(req.postData(), req.headers()['content-type']);
      Object.assign(f, meta, { content, modifiedTime: now() });
      return json(pick(f));
    }
    if (u.searchParams.get('alt') === 'media') return route.fulfill({ status: 200, contentType: 'application/json', body: f.content });
    return json(pick(f));
  }
  return json({ error: { message: 'non simulé : ' + p } }, 400);
}
const GIS = `window.google = window.google || {}; google.accounts = { oauth2: {
  initTokenClient: (c) => ({ requestAccessToken: () => setTimeout(() => c.callback({ access_token: 'jeton-test', expires_in: 3600 }), 10) }),
  revoke: (t, cb) => cb && cb() } };`;

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.route('https://accounts.google.com/gsi/client', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: GIS }));
  await ctx.route('https://www.googleapis.com/**', handle);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let n = 0;
  const t = async (name, fn) => { await fn(); n++; console.log('✓ ' + name); };

  await page.goto(url);
  await page.waitForFunction(() => document.body.classList.contains('ready'));

  await t('sans identifiant client : la fenêtre explique la configuration', async () => {
    await page.click('text=☁ Google Drive');
    await page.waitForSelector('.drive-setup');
    await page.fill('.drive-setup input >> nth=0', '123456789012-abc.apps.googleusercontent.com');
    await page.click('text=Enregistrer la configuration');
    await page.waitForSelector('text=Se connecter avec Google');
  });

  await t('connexion : compte affiché, dossier « Station d’écriture » créé', async () => {
    await page.click('text=Se connecter avec Google');
    await page.waitForSelector('.drive-who >> text=test@example.com');
    await page.waitForSelector('.drive-folder >> text=Station d’écriture');
    const folders = Object.values(drive.files).filter(f => f.mimeType === 'application/vnd.google-apps.folder');
    assert.strictEqual(folders.length, 1);
    assert.strictEqual(folders[0].appProperties.seFolder, '1');
    await page.click('.modal-foot >> text=Fermer');
  });

  let pid;
  await t('enregistrer le projet ouvert sur Drive', async () => {
    pid = await page.evaluate(async () => { const p = SE.projects.create('roman', 'Les Heures claires'); await SE.projects.persist(p); await SE.app.openProject(p.id); return p.id; });
    await page.evaluate(() => { SE.editor.ed.innerHTML = '<p>Premier paragraphe sur Drive.</p>'; SE.app.flush(); });
    await page.click('#btn-drive');
    await page.click('text=☁ Enregistrer sur Drive');
    await page.waitForSelector('.drive-file >> text=Les Heures claires');
    const files = Object.values(drive.files).filter(f => f.appProperties && f.appProperties.seProjectId === pid);
    assert.strictEqual(files.length, 1);
    assert.strictEqual(files[0].name, 'les-heures-claires.station.json');
    assert.ok(JSON.parse(files[0].content).items, 'contenu = sauvegarde complète');
    assert.ok(files[0].content.includes('Premier paragraphe sur Drive.'));
    await page.click('.modal-foot >> text=Fermer');
    await page.waitForSelector('#drive-state.ok');
  });

  await t('un deuxième enregistrement met à jour le même fichier', async () => {
    await page.evaluate(() => { SE.editor.ed.innerHTML = '<p>Version deux.</p>'; SE.app.flush(); });
    await page.evaluate(() => SE.drive.quickSave(SE.app.project));
    await page.waitForFunction(() => document.querySelector('#toasts') && /Enregistré sur Google Drive/.test(document.querySelector('#toasts').textContent));
    const files = Object.values(drive.files).filter(f => f.appProperties && f.appProperties.seProjectId === pid);
    assert.strictEqual(files.length, 1);
    assert.ok(files[0].content.includes('Version deux.'));
  });

  await t('envoi automatique après une modification', async () => {
    await page.evaluate(() => { SE.editor.ed.innerHTML = '<p>Version trois, automatique.</p>'; SE.bus.emit('doc-change'); return SE.app.persist(); });
    await page.waitForTimeout(16000); // l'envoi automatique part 15 s après la dernière modification
    const f = Object.values(drive.files).find(f => f.appProperties && f.appProperties.seProjectId === pid);
    assert.ok(f.content.includes('Version trois, automatique.'), 'le fichier Drive a reçu la modification');
  });

  await t('conflit : une version plus récente faite ailleurs n’est pas écrasée automatiquement', async () => {
    const f = Object.values(drive.files).find(f => f.appProperties && f.appProperties.seProjectId === pid);
    const other = JSON.parse(f.content); other.title = 'Modifié ailleurs'; other.updated = Date.now() + 99999;
    f.content = JSON.stringify(other); f.appProperties.seUpdated = String(other.updated);
    const r = await page.evaluate(() => SE.drive.save(SE.app.project, { auto: true }));
    assert.strictEqual(r.conflict, true);
    assert.ok(f.content.includes('Modifié ailleurs'));
  });

  await t('charger depuis Drive : remplace la copie locale (même projet)', async () => {
    await page.click('#btn-drive');
    await page.click('.drive-file >> text=Ouvrir');
    await page.click('text=Remplacer par la version Drive');
    await page.waitForFunction(() => SE.app.project && SE.app.project.title === 'Modifié ailleurs');
    const r = await page.evaluate(() => ({ id: SE.app.project.id, n: SE.projects.list().length, link: SE.app.project.meta.drive }));
    assert.strictEqual(r.id, pid);
    assert.strictEqual(r.n, 1);
    assert.ok(r.link && r.link.fileId, 'le projet reste lié au fichier Drive');
    // plus de conflit : l'enregistrement suivant passe
    const s = await page.evaluate(() => SE.drive.save(SE.app.project, { auto: true }));
    assert.ok(s.file && !s.conflict);
  });

  await t('charger un projet absent de ce navigateur (autre appareil)', async () => {
    await page.evaluate(async (id) => { SE.app.showHome(); await SE.projects.remove(id); SE.app.showHome(); }, pid);
    assert.strictEqual(await page.locator('.proj-card').count(), 0);
    await page.click('text=☁ Google Drive');
    await page.click('.drive-file >> text=Ouvrir');
    await page.waitForFunction((id) => SE.app.project && SE.app.project.id === id, pid);
    assert.ok((await page.evaluate(() => SE.editor.ed.textContent)).includes('Version trois'));
  });

  await t('session expirée : la barre d’état propose de se reconnecter', async () => {
    await page.evaluate(() => { SE.drive._setToken(null); SE.bus.emit('drive'); });
    await page.waitForSelector('#drive-state.err >> text=Reconnecter');
    const e = await page.evaluate(() => SE.drive.save(SE.app.project).then(() => '', x => x.message));
    assert.ok(/reconnectez/.test(e));
  });

  await t('dupliquer un projet ne garde pas le lien Drive', async () => {
    const link = await page.evaluate(async () => { const p = await SE.projects.importJSON(SE.app.project); return p.meta.drive; });
    assert.strictEqual(link, undefined);
  });

  assert.deepStrictEqual(errors, []);
  console.log(`\n${n} tests réussis.`);
  await browser.close(); server.close();
})().catch(async (e) => { console.error(e); process.exit(1); });
