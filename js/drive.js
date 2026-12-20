/* Google Drive : connexion au compte Google, choix d'un dossier, enregistrement et chargement de projets.
   Tout se passe dans le navigateur (Google Identity Services + API REST de Drive v3) : aucun serveur.
   Portée demandée : drive.file — l'application ne voit que les fichiers qu'elle a créés
   ou que l'utilisateur·rice lui a montrés avec le sélecteur Google. */
(function () {
  'use strict';
  const NS = window.SE;
  const { h } = NS;

  /* Identifiant client OAuth du site publié (facultatif) : s'il est rempli ici, les visiteurs
     n'ont rien à configurer. Sinon chacun peut saisir le sien dans la fenêtre Google Drive. */
  const DEFAULT_CLIENT_ID = '24269249796-id76mu1id8utfmmed32ga030si0dtcpg.apps.googleusercontent.com';
  const DEFAULT_API_KEY = 'AIzaSyBrh349JQloR_dbpGbg5sG3NnltjrHqFcU'; // facultatif : active le sélecteur Google (choisir un dossier ou un fichier existant)

  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
  const FOLDER_MIME = 'application/vnd.google-apps.folder';
  const DEFAULT_FOLDER = 'Station d’écriture';
  const EXT = '.station.json';

  /* ---------- configuration et jeton ---------- */
  const cfg = Object.assign({ clientId: '', apiKey: '', folderId: '', folderName: '', email: '', name: '', auto: true }, NS.store.get('drive', {}));
  const saveCfg = () => NS.store.set('drive', cfg);
  const clientId = () => (cfg.clientId || DEFAULT_CLIENT_ID || '').trim();
  const apiKey = () => (cfg.apiKey || DEFAULT_API_KEY || '').trim();

  let token = null; // { value, exp }
  try { const t = JSON.parse(sessionStorage.getItem('se.drive.token') || 'null'); if (t && t.exp > Date.now() + 60000) token = t; } catch (e) { /* ignore */ }
  const tokenOk = () => !!(token && token.exp > Date.now() + 30000);
  const setToken = (t) => { token = t; try { if (t) sessionStorage.setItem('se.drive.token', JSON.stringify(t)); else sessionStorage.removeItem('se.drive.token'); } catch (e) { /* ignore */ } };

  const scripts = {};
  const loadScript = (src) => scripts[src] || (scripts[src] = new Promise((res, rej) => {
    const s = h('script', { src, async: true });
    s.onload = res;
    s.onerror = () => { delete scripts[src]; rej(new Error('Impossible de joindre Google (connexion ou bloqueur ?)')); };
    document.head.appendChild(s);
  }));
  const gis = () => (window.google && google.accounts && google.accounts.oauth2) ? Promise.resolve() : loadScript('https://accounts.google.com/gsi/client');

  /** Demande un jeton d'accès (ouvre la fenêtre Google : à appeler depuis un clic). */
  async function signIn(opts) {
    if (!clientId()) throw new Error('Aucun identifiant client OAuth configuré.');
    await gis();
    return new Promise((res, rej) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: clientId(), scope: SCOPE,
        callback: (r) => {
          if (!r || r.error) { rej(new Error(r && (r.error_description || r.error) || 'connexion refusée')); return; }
          setToken({ value: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 });
          res(token.value);
        },
        error_callback: (e) => rej(new Error(e && e.type === 'popup_closed' ? 'Fenêtre de connexion fermée.' : e && e.type === 'popup_failed_to_open' ? 'Fenêtre de connexion bloquée par le navigateur.' : (e && e.message) || 'connexion interrompue')),
      });
      client.requestAccessToken({ prompt: opts && opts.consent ? 'consent' : '', login_hint: cfg.email || undefined });
    });
  }

  async function connect() {
    await signIn({ consent: !cfg.email });
    const about = await api('GET', '/about?fields=user(displayName,emailAddress)');
    cfg.email = about.user.emailAddress || ''; cfg.name = about.user.displayName || '';
    if (!cfg.folderId) await useFolder(await ensureAppFolder());
    else await checkFolder();
    saveCfg();
    emit();
  }

  function disconnect() {
    const t = token && token.value;
    setToken(null);
    cfg.email = ''; cfg.name = '';
    saveCfg();
    try { if (t && window.google && google.accounts && google.accounts.oauth2) google.accounts.oauth2.revoke(t, () => {}); } catch (e) { /* ignore */ }
    emit();
  }

  /* ---------- appels à l'API ---------- */
  async function api(method, path, body, opts) {
    if (!tokenOk()) { setToken(null); emit(); throw Object.assign(new Error('Session Google expirée : reconnectez-vous.'), { auth: true }); }
    const headers = Object.assign({ Authorization: 'Bearer ' + token.value }, opts && opts.headers);
    let payload = body;
    if (body && !(typeof body === 'string') && !(body instanceof Blob)) { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json; charset=UTF-8'; }
    const r = await fetch((opts && opts.base || API) + path, { method, headers, body: payload });
    if (r.status === 401) { setToken(null); emit(); throw Object.assign(new Error('Session Google expirée : reconnectez-vous.'), { auth: true }); }
    if (!r.ok) {
      let msg = r.status + ' ' + r.statusText;
      try { const j = await r.json(); if (j.error && j.error.message) msg = j.error.message; } catch (e) { /* ignore */ }
      throw Object.assign(new Error('Google Drive : ' + msg), { status: r.status });
    }
    if (opts && opts.raw) return r.text();
    return r.status === 204 ? null : r.json();
  }
  const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const FILE_FIELDS = 'id,name,modifiedTime,size,appProperties,mimeType,parents';

  async function ensureAppFolder() {
    const r = await api('GET', '/files?' + new URLSearchParams({ q: `mimeType='${FOLDER_MIME}' and trashed=false and appProperties has { key='seFolder' and value='1' }`, fields: 'files(id,name)', pageSize: '10' }));
    if (r.files && r.files.length) return r.files[0];
    return api('POST', '/files?fields=id,name', { name: DEFAULT_FOLDER, mimeType: FOLDER_MIME, appProperties: { seFolder: '1' } });
  }
  async function useFolder(f) { cfg.folderId = f.id; cfg.folderName = f.name; saveCfg(); emit(); }
  async function checkFolder() {
    try {
      const f = await api('GET', '/files/' + encodeURIComponent(cfg.folderId) + '?fields=id,name,trashed');
      if (f.trashed) throw new Error('trashed');
      cfg.folderName = f.name;
    } catch (e) {
      if (e.auth) throw e;
      await useFolder(await ensureAppFolder());
      NS.toast('Le dossier Drive choisi est introuvable : retour au dossier « ' + cfg.folderName + ' ».', 5000);
    }
  }
  async function createFolder(name) {
    const f = await api('POST', '/files?fields=id,name', { name, mimeType: FOLDER_MIME, appProperties: { seFolder: '1' } });
    await useFolder(f);
    return f;
  }

  /** projets (sauvegardes) présents dans le dossier */
  async function list() {
    const r = await api('GET', '/files?' + new URLSearchParams({
      q: `${q(cfg.folderId)} in parents and trashed=false and mimeType!='${FOLDER_MIME}'`,
      fields: `files(${FILE_FIELDS})`, orderBy: 'modifiedTime desc', pageSize: '200',
    }));
    return (r.files || []).filter(f => f.appProperties && f.appProperties.seProjectId || /\.json$/i.test(f.name));
  }

  async function findFile(p) {
    const link = p.meta && p.meta.drive;
    if (link && link.fileId && link.folderId === cfg.folderId) {
      try {
        const f = await api('GET', '/files/' + encodeURIComponent(link.fileId) + '?fields=' + FILE_FIELDS + ',trashed');
        if (!f.trashed && (f.parents || []).includes(cfg.folderId)) return f;
      } catch (e) { if (e.auth) throw e; }
    }
    const r = await api('GET', '/files?' + new URLSearchParams({
      q: `${q(cfg.folderId)} in parents and trashed=false and appProperties has { key='seProjectId' and value=${q(p.id)} }`,
      fields: `files(${FILE_FIELDS})`, pageSize: '5',
    }));
    return (r.files || [])[0] || null;
  }

  function multipart(meta, json) {
    const b = 'se' + Math.random().toString(36).slice(2);
    const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${b}--`;
    return { body: new Blob([body]), headers: { 'Content-Type': 'multipart/related; boundary=' + b } };
  }

  /**
   * Enregistre un projet dans le dossier. opts.auto : enregistrement automatique (ne demande rien,
   * ne remplace jamais une version plus récente faite ailleurs).
   * Renvoie { file } ou { conflict: true }.
   */
  async function save(p, opts) {
    opts = opts || {};
    if (!cfg.folderId) await useFolder(await ensureAppFolder());
    const existing = await findFile(p);
    const link = (p.meta && p.meta.drive) || {};
    const remoteStamp = existing && existing.appProperties ? Number(existing.appProperties.seUpdated || 0) : 0;
    if (existing && remoteStamp && remoteStamp !== Number(link.synced || 0)) {
      // le fichier a été modifié ailleurs depuis notre dernière synchronisation
      if (opts.auto) return { conflict: true, file: existing };
      const ok = await NS.confirm('Version plus récente sur Drive', `« ${existing.name} » a été modifié sur Google Drive (${NS.fmtDate(new Date(existing.modifiedTime))}) depuis votre dernier enregistrement depuis ce navigateur. L’écraser avec la version de ce navigateur ?`, 'Écraser sur Drive');
      if (!ok) return { cancelled: true };
    }
    const stamp = p.updated || Date.now();
    p.meta = p.meta || {};
    const prev = p.meta.drive;
    p.meta.drive = { fileId: existing ? existing.id : (link.fileId || ''), folderId: cfg.folderId, synced: stamp, at: Date.now() };
    const json = JSON.stringify(p);
    const meta = { name: NS.slug(p.title) + EXT, mimeType: 'application/json', appProperties: { seProjectId: p.id, seUpdated: String(stamp), seMode: p.mode, seTitle: String(p.title).slice(0, 100) } };
    let file;
    try {
      if (existing) {
        const m = multipart(meta, json);
        file = await api('PATCH', '/files/' + encodeURIComponent(existing.id) + '?uploadType=multipart&fields=' + FILE_FIELDS, m.body, { base: UPLOAD, headers: m.headers });
      } else {
        const m = multipart(Object.assign({ parents: [cfg.folderId] }, meta), json);
        file = await api('POST', '/files?uploadType=multipart&fields=' + FILE_FIELDS, m.body, { base: UPLOAD, headers: m.headers });
      }
    } catch (e) { p.meta.drive = prev; throw e; }
    p.meta.drive.fileId = file.id;
    p.meta.lastBackup = Date.now();
    emit();
    return { file };
  }

  /** télécharge un fichier et l'installe comme projet local (même identifiant, pour pouvoir le réenregistrer) */
  async function load(file) {
    const text = await api('GET', '/files/' + encodeURIComponent(file.id) + '?alt=media', null, { raw: true });
    let obj;
    try { obj = JSON.parse(text); } catch (e) { throw new Error('« ' + file.name + ' » n’est pas un fichier JSON valide.'); }
    if (!obj || !obj.items || !obj.root || !obj.mode) throw new Error('« ' + file.name + ' » n’est pas une sauvegarde de Station d’écriture.');
    const inFolder = (file.parents || []).includes(cfg.folderId);
    const local = NS.projects.list().find(r => r.id === obj.id);
    let asCopy = false;
    if (local) {
      const choice = await choose('Ce projet existe déjà ici',
        `« ${local.title} » est déjà dans ce navigateur (modifié le ${NS.fmtDate(local.updated)}). La version de Drive date du ${NS.fmtDate(new Date(file.modifiedTime))}.`,
        [{ id: 'replace', label: 'Remplacer par la version Drive', primary: true }, { id: 'copy', label: 'Ouvrir comme copie' }]);
      if (!choice) return null;
      asCopy = choice === 'copy';
    }
    const stamp = Number(file.appProperties && file.appProperties.seUpdated) || obj.updated || 0;
    if (asCopy) {
      obj.title = (obj.title || 'Projet') + ' (copie Drive)';
      if (obj.meta) delete obj.meta.drive;
      return NS.projects.importJSON(obj);
    }
    obj.meta = obj.meta || {};
    if (inFolder) obj.meta.drive = { fileId: file.id, folderId: cfg.folderId, synced: stamp, at: Date.now() };
    else delete obj.meta.drive;
    if (NS.app.project && NS.app.project.id === obj.id) NS.app.project = null; // on ne réenregistre pas l'ancienne version par-dessus
    return NS.projects.importJSON(obj, { keepId: true });
  }

  function choose(title, text, options) {
    return new Promise((res) => {
      let done = false;
      NS.modal({ title, body: h('p', null, text), actions: [{ label: 'Annuler' }].concat(options.map(o => ({ label: o.label, primary: o.primary, run: () => { done = true; res(o.id); } }))), onclose: () => { if (!done) res(null); } });
    });
  }

  /* ---------- sélecteur Google (facultatif, nécessite une clé d'API) ---------- */
  async function picker(kind) {
    if (!apiKey()) throw new Error('Le sélecteur Google nécessite une clé d’API (voir la configuration).');
    if (!tokenOk()) await signIn();
    await loadScript('https://apis.google.com/js/api.js');
    await new Promise((res, rej) => gapi.load('picker', { callback: res, onerror: () => rej(new Error('sélecteur indisponible')) }));
    return new Promise((res) => {
      const G = google.picker;
      let view;
      if (kind === 'folder') view = new G.DocsView(G.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes(FOLDER_MIME);
      else view = new G.DocsView(G.ViewId.DOCS).setIncludeFolders(true).setMimeTypes('application/json,text/plain,application/octet-stream');
      const appId = (clientId().match(/^(\d+)-/) || [])[1];
      const b = new G.PickerBuilder().addView(view).setOAuthToken(token.value).setDeveloperKey(apiKey()).setLocale('fr')
        .setTitle(kind === 'folder' ? 'Choisir le dossier des projets' : 'Ouvrir une sauvegarde (.json)')
        .setCallback((d) => {
          if (d[G.Response.ACTION] === G.Action.PICKED) res(d[G.Response.DOCUMENTS][0]);
          else if (d[G.Response.ACTION] === G.Action.CANCEL) res(null);
        });
      if (appId) b.setAppId(appId);
      b.build().setVisible(true);
    });
  }

  /* ---------- enregistrement automatique des projets liés ---------- */
  let autoTimer = null, autoState = '';
  function autoSave(p) {
    if (!cfg.auto || !p || !p.meta || !p.meta.drive || !clientId() || !cfg.email) return;
    if (p.meta.drive.folderId !== cfg.folderId) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(async () => {
      if (!tokenOk()) { autoState = 'expired'; emit(); return; }
      if (NS.app.project !== p) return;
      autoState = 'saving'; emit();
      try {
        const r = await save(p, { auto: true });
        autoState = r.conflict ? 'conflict' : '';
        if (r.conflict) NS.toast('☁ Une version plus récente de ce projet est sur Google Drive : enregistrement automatique suspendu.', 6000);
        else await NS.projects.persist(p); // garder le lien Drive à jour localement (sans relancer d'envoi)
      } catch (e) { autoState = e.auth ? 'expired' : 'error'; console.warn(e); }
      emit();
    }, 15000);
  }

  /* ---------- état (barre d'état) ---------- */
  function emit() { NS.bus.emit('drive'); }
  function status(p) {
    if (!clientId() || !cfg.email) return null;
    const linked = p && p.meta && p.meta.drive && p.meta.drive.folderId === cfg.folderId;
    if (!tokenOk()) return { cls: 'err', text: '☁ Reconnecter', title: 'Session Google expirée : cliquez pour vous reconnecter.' };
    if (autoState === 'saving') return { cls: 'pending', text: '☁ Envoi…', title: 'Enregistrement sur Google Drive' };
    if (autoState === 'conflict') return { cls: 'err', text: '☁ Conflit', title: 'Une version plus récente est sur Drive. Ouvrez la fenêtre Google Drive pour choisir.' };
    if (autoState === 'error') return { cls: 'err', text: '☁ Erreur', title: 'Le dernier envoi vers Drive a échoué.' };
    if (!linked) return { cls: '', text: '☁ Drive', title: 'Connecté à Google Drive (' + cfg.email + '). Ce projet n’y est pas encore enregistré.' };
    return { cls: 'ok', text: '☁ ' + (p.meta.drive.at ? new Date(p.meta.drive.at).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) : 'Drive'), title: 'Enregistré sur Google Drive (' + cfg.folderName + ')' + (p.meta.drive.at ? ' à ' + new Date(p.meta.drive.at).toLocaleTimeString('fr-CA') : '') + (cfg.auto ? ' · envoi automatique' : '') };
  }

  /* ================================================================ fenêtre */
  function dialog(opts) {
    opts = opts || {};
    const body = h('div.drive');
    const m = NS.modal({ title: 'Google Drive', wide: true, body, cls: 'drive-modal', actions: [{ label: 'Fermer', primary: true }] });
    const off = NS.bus.on('drive', () => { if (document.body.contains(body)) draw(); else off(); });
    let files = null, busy = '', err = '';
    const run = async (label, fn) => {
      busy = label; err = ''; draw();
      try { await fn(); } catch (e) { err = e.message || String(e); console.warn(e); }
      busy = ''; draw();
    };
    const refresh = () => run('Lecture du dossier…', async () => { files = await list(); });
    const cur = () => NS.app.project;

    function setup() {
      const idIn = h('input.text', { value: cfg.clientId, placeholder: '123456789012-abcdef….apps.googleusercontent.com', spellcheck: false });
      const keyIn = h('input.text', { value: cfg.apiKey, placeholder: 'AIza… (facultatif)', spellcheck: false });
      return h('div.drive-setup', null,
        h('p', null, 'Pour se connecter à Google Drive, ce site a besoin d’un ', h('b', null, 'identifiant client OAuth'), ' Google (gratuit). À faire une seule fois :'),
        h('ol.small', null,
          h('li', null, 'Sur ', h('a', { href: 'https://console.cloud.google.com/', target: '_blank', rel: 'noopener' }, 'console.cloud.google.com'), ', créez un projet puis activez l’API ', h('b', null, 'Google Drive API'), ' (et ', h('b', null, 'Google Picker API'), ' pour choisir un dossier existant).'),
          h('li', null, 'Écran de consentement OAuth : type « Externe », ajoutez votre adresse comme utilisateur test, portée ', h('code', null, 'drive.file'), '.'),
          h('li', null, 'Identifiants → Créer → ID client OAuth → « Application Web ». Origine JavaScript autorisée : ', h('code', null, location.origin), '.'),
          h('li', null, 'Collez l’ID client ci-dessous. La clé d’API (Identifiants → Clé API) est facultative : elle permet de choisir un dossier ou un fichier existant de votre Drive.')),
        h('label.field-label', null, 'ID client OAuth'), idIn,
        h('label.field-label', null, 'Clé d’API (facultatif)'), keyIn,
        h('div.row', null, h('button.btn.primary', { onclick: () => { cfg.clientId = idIn.value.trim(); cfg.apiKey = keyIn.value.trim(); saveCfg(); setToken(null); draw(); } }, 'Enregistrer la configuration')),
        location.protocol === 'file:' ? h('p.drive-err.small', null, 'La connexion Google ne fonctionne pas depuis un fichier local (file://) : servez le site en http(s).') : null);
    }

    function draw() {
      body.innerHTML = '';
      if (!clientId() || opts.setup) { opts.setup = false; body.append(setup()); return; }
      const connected = !!cfg.email && tokenOk();
      const head = h('div.drive-head', null,
        h('span.drive-logo', null, '☁'),
        h('div.drive-who', null,
          connected ? [h('b', null, cfg.name || cfg.email), h('span.muted.small', null, cfg.email)]
            : cfg.email ? [h('b', null, 'Session expirée'), h('span.muted.small', null, cfg.email)]
              : [h('b', null, 'Non connecté'), h('span.muted.small', null, 'Connectez votre compte Google pour enregistrer vos projets dans un dossier Drive.')]),
        h('span.spacer'),
        connected ? h('button.btn.sm', { onclick: () => { disconnect(); files = null; draw(); } }, 'Se déconnecter')
          : h('button.btn.primary', { disabled: !!busy, onclick: () => run('Connexion…', async () => { await connect(); files = await list(); }) }, cfg.email ? 'Se reconnecter' : 'Se connecter avec Google'));
      body.append(head);
      if (busy) body.append(h('p.muted.small.drive-busy', null, '⏳ ' + busy));
      if (err) body.append(h('p.drive-err.small', null, '⚠ ' + err));
      if (!connected) {
        body.append(h('p.muted.small', null, 'Seuls les fichiers créés par Station d’écriture (ou choisis par vous avec le sélecteur) sont visibles par l’application : elle n’a pas accès au reste de votre Drive.'),
          h('div.row', null, h('button.btn.sm', { onclick: () => { opts.setup = true; draw(); } }, 'Configuration…')));
        return;
      }
      // dossier
      body.append(h('div.drive-folder', null,
        h('span', null, '📁 Dossier : ', h('b', null, cfg.folderName || '…')),
        h('span.spacer'),
        apiKey() ? h('button.btn.sm', { disabled: !!busy, onclick: () => run('Choix du dossier…', async () => { const d = await picker('folder'); if (d) { await useFolder({ id: d.id, name: d.name }); files = await list(); } }) }, 'Choisir un dossier existant…') : null,
        h('button.btn.sm', { disabled: !!busy, onclick: async () => { const n = await NS.ask('Nouveau dossier Drive', 'Nom du dossier :', DEFAULT_FOLDER, { ok: 'Créer' }); if (n && n.trim()) run('Création du dossier…', async () => { await createFolder(n.trim()); files = await list(); }); } }, 'Nouveau dossier…')));
      body.append(h('label.w-check.small', null, h('input', { type: 'checkbox', checked: cfg.auto, onchange: (e) => { cfg.auto = e.target.checked; saveCfg(); emit(); } }), ' Envoyer automatiquement sur Drive les modifications des projets qui y sont enregistrés'));
      // projet courant
      const p = cur();
      if (p) {
        const linked = p.meta && p.meta.drive && p.meta.drive.folderId === cfg.folderId;
        body.append(h('div.drive-current', null,
          h('div', null, h('b', null, p.title), h('div.muted.small', null, linked ? 'Enregistré dans ce dossier' + (p.meta.drive.at ? ' le ' + NS.fmtDate(p.meta.drive.at) : '') : 'Pas encore enregistré dans ce dossier')),
          h('span.spacer'),
          h('button.btn.primary', { disabled: !!busy, onclick: () => run('Enregistrement…', async () => { NS.app.flush(); const r = await save(p); if (r.file) { await NS.app.persist(); NS.toast('☁ Enregistré sur Google Drive.'); files = await list(); } }) }, '☁ Enregistrer sur Drive')));
      }
      // liste
      const listBox = h('div.drive-list');
      body.append(h('div.drive-list-head', null, h('h3', null, 'Projets dans ce dossier'), h('span.spacer'),
        apiKey() ? h('button.btn.sm', { disabled: !!busy, onclick: () => run('Ouverture…', async () => { const d = await picker('file'); if (d) { const f = await api('GET', '/files/' + encodeURIComponent(d.id) + '?fields=' + FILE_FIELDS); await openFile(f, m); } }) }, 'Parcourir Drive…') : null,
        h('button.btn.sm', { disabled: !!busy, title: 'Actualiser', onclick: refresh }, '↻')), listBox);
      if (!files) { listBox.append(h('p.muted.small', null, busy ? '…' : 'Cliquez sur ↻ pour lire le dossier.')); return; }
      if (!files.length) { listBox.append(h('p.muted.small', null, 'Aucun projet dans ce dossier pour l’instant.' + (p ? ' Enregistrez le projet ouvert avec le bouton ci-dessus.' : ' Ouvrez un projet puis « Enregistrer sur Drive », ou utilisez le menu ⋯ d’un projet.'))); return; }
      files.forEach(f => {
        const ap = f.appProperties || {};
        const mode = ap.seMode && NS.modes.get(ap.seMode);
        const local = ap.seProjectId && NS.projects.list().find(r => r.id === ap.seProjectId);
        listBox.append(h('div.drive-file', null,
          h('span.mode-ico.sm', null, mode ? mode.icon : '📄'),
          h('div.drive-file-main', null, h('b', null, ap.seTitle || f.name.replace(/\.station\.json$|\.json$/i, '')),
            h('span.muted.small', null, `${f.name} · ${NS.fmtDate(new Date(f.modifiedTime))}` + (f.size ? ` · ${Math.max(1, Math.round(f.size / 1024))} Ko` : '') + (local ? ' · aussi dans ce navigateur' : ''))),
          h('button.btn.sm', { disabled: !!busy, onclick: () => run('Téléchargement…', () => openFile(f, m)) }, 'Ouvrir')));
      });
    }
    draw();
    if (clientId() && cfg.email && tokenOk()) refresh();
    return m;
  }

  async function openFile(f, modal) {
    NS.app.flush();
    if (NS.app.project) await NS.app.persist();
    const p = await load(f);
    if (!p) return;
    if (modal) modal.close();
    NS.toast('☁ Projet chargé depuis Google Drive.');
    await NS.app.openProject(p.id);
  }

  /** enregistrement en un geste (menu, palette) : se connecte d'abord si besoin */
  async function quickSave(p) {
    if (!clientId() || !cfg.email || !tokenOk()) { dialog(); return; }
    try {
      NS.app.flush();
      const r = await save(p);
      if (r.file) { if (NS.app.project === p) await NS.app.persist(); else await NS.projects.persist(p); NS.toast('☁ Enregistré sur Google Drive (' + cfg.folderName + ').'); }
    } catch (e) { NS.toast('☁ ' + e.message, 6000); }
  }

  NS.drive = {
    get cfg() { return cfg; }, get connected() { return !!cfg.email && tokenOk(); }, get configured() { return !!clientId(); },
    dialog, save, load, list, quickSave, autoSave, status, connect, disconnect, signIn,
    _setToken: setToken, // tests
  };
})();
