# Station d’écriture

Un atelier d’écriture complet qui tourne entièrement dans le navigateur. Pas d’étape de build, pas de compte, rien n’est envoyé sur un serveur (sauf, si vous le voulez, dans votre propre Google Drive).

Cinq modes, chacun avec ses outils :

| Mode | Ce qu’il apporte |
| --- | --- |
| 📖 **Roman** | Classeur Parties / Chapitres / Scènes, mise en forme complète (styles de paragraphe, polices, tailles, couleurs, surlignage, alignements, listes, citations, liens, ruptures de scène ⁂, exposant / indice), retrait de première ligne, texte justifié, tableau de liège des chapitres. |
| 🎬 **Scénario** (cinéma / télé) | Format standard en Courier : en-tête de scène, action, personnage, parenthèse, dialogue, transition, plan, centré, note. **Entrée** et **Tab** enchaînent les éléments comme dans les logiciels pros, **Ctrl+1…9** choisit l’élément. Une ligne qui commence par `INT.` / `EXT.` devient un en-tête de scène. Autocomplétion des personnages, des lieux, des moments de la journée et des transitions. Scènes numérotées, durée estimée (1 page ≈ 1 minute), page de titre, import et export **Fountain**. |
| 🎭 **Théâtre** | Actes, scènes, personnages en scène, didascalies, personnage, réplique, vers. « Acte II » ou « Scène 3 » en début de ligne crée l’élément. Décompte des répliques et des mots par personnage, durée de jeu estimée. |
| 💥 **Bande dessinée** (script de comics) | Planches, cases, descriptions pour le dessin, « qui parle » et bulles. **Numérotation automatique** : planches (doubles pages comprises, avec page de gauche / droite), cases par planche, bulles par planche (elles repartent à 1, comme l’attendent les lettreurs). Libellés en français (PLANCHE 1 · CASE 2) ou en anglais (PAGE ONE · PANEL TWO). Récitatifs, onomatopées (SFX), hors-champ (HC / OP), pensées, chuchotements… proposés automatiquement. Avertissements : bulle de plus de 25 mots, case de plus de 4 bulles ou 50 mots, planche de plus de 7 cases. Notes pour le dessin et le lettrage, objectif en planches, statistiques (cases par planche, mots par bulle, mots par personnage). Coller ou importer un script en texte (PAGE ONE / PANEL 1 / 1. TOM: …) le met en forme. Export du script complet et d’un **script de lettrage**. |
| 🌳 **Dialogues interactifs** | Graphe de nœuds (réplique + choix) qu’on déplace et qu’on zoome, liens tirés à la souris, conditions et effets sur des variables (`courage >= 2 && !trahi`, `argent -= 5; trahi = vrai`, `{argent}` dans le texte), vérification (impasses, nœuds inaccessibles, variables inconnues), **mode test** jouable, export **JSON**, **Ink**, **Yarn Spinner** et texte lisible. |

## Navigation

- **Plan** : le classeur, avec glisser-déposer, statuts (idée, premier jet, révision, terminé), compteurs de mots, menu contextuel, dupliquer. Un clic sur un dossier ouvre le **tableau de liège** (une fiche par scène, synopsis modifiable, réordonnable).
- **Scènes / Titres / Planches / Nœuds** : le plan du document ouvert (en-têtes de scène, actes et scènes, titres de chapitre, nœuds du graphe), avec filtre. On y saute d’un clic et on y monte ou descend des scènes entières. Les annotations y sont listées aussi.
- **Fiches** : personnages, lieux, objets, recherches. Les noms des personnages alimentent l’autocomplétion, et la fiche indique dans quels documents ils apparaissent.
- **Infos** : synopsis, notes et statut du document, **instantanés** (copies figées à restaurer), titre du projet, auteur·e, logline, objectif en mots et échéance (avec le rythme quotidien nécessaire).
- **Ctrl+K** : palette « Aller à… » qui cherche dans les documents, les scènes, les fiches et toutes les actions.

## Confort d’écriture

- Widgets (colonne de droite ; on peut les replier, les réordonner, les masquer) :
  - minuteur de concentration (pomodoro) qui compte les mots écrits pendant la session, avec mode zen automatique si on le souhaite ;
  - objectifs : mots du jour, série de jours, graphique sur 7 jours ;
  - **musique** : on colle un lien YouTube / YouTube Music, Spotify, SoundCloud, Apple Music, Deezer, Mixcloud, Vimeo, Twitch, ou une radio en ligne ; il y a une liste de lecture et un mini-lecteur dans la barre d’état (repris de *solitaire n’ chill*) ;
  - ambiance générée dans le navigateur : pluie, vent, feu de bois, café ;
  - statistiques du document, bloc-notes, horloge, relances d’écriture et générateur de noms.
- Typographie automatique **Québec** ou **France** : guillemets « », apostrophe ’, tiret —, points de suspension …, espaces insécables (France : espaces fines avant ; ! ?).
- Mode **zen** (plein écran, sans interface), défilement **machine à écrire**, paragraphes inactifs estompés, sons de machine à écrire.
- Rechercher / remplacer dans le document ou dans tout le projet, avec un instantané automatique avant un remplacement global.
- Annotations sur un passage (Ctrl+Alt+M), jamais exportées.
- Thèmes Nuit, Encre, Forêt, Papier, Sépia, plusieurs fonds ou une image à vous, couleur d’accent, police, taille, interligne et largeur de la page.
- Sauvegarde automatique dans le navigateur (IndexedDB), un rappel d’exporter une sauvegarde de temps en temps, et enregistrement dans un dossier **Google Drive** (voir plus bas).

## Exports et imports

PDF (via l’impression, mise en page manuscrit ou scénario), page web, Word (.doc), Fountain, Markdown, texte brut, script de lettrage (BD), et **sauvegarde complète .json**, réimportable. L’import accepte une sauvegarde .json, un fichier .fountain (qui devient un projet scénario), un script de BD en .txt (reconnu à ses « PAGE ONE » / « PANEL 1 », il devient un projet BD), ou un fichier .txt / .md / .html (qui devient un document).

## Google Drive

Le bouton **☁ Google Drive** (accueil, barre du haut, menu ⋯, préférences) connecte un compte Google et un dossier Drive :

- **Se connecter avec Google** : à la première connexion, l’application crée un dossier « Station d’écriture » dans votre Drive (on peut en créer un autre, ou en choisir un existant si une clé d’API est configurée).
- **☁ Enregistrer sur Drive** : le projet ouvert est enregistré dans le dossier sous forme de sauvegarde complète (`titre.station.json`). Un nouvel enregistrement met à jour le même fichier. On peut aussi enregistrer depuis le menu ⋯ d’un projet de l’accueil.
- **Envoi automatique** (activé par défaut, désactivable) : une fois un projet enregistré sur Drive, ses modifications y sont envoyées 15 secondes après la dernière frappe. La barre d’état indique l’heure du dernier envoi (☁ 14:32) ; un clic ouvre la fenêtre Drive.
- **Ouvrir** : la liste des projets du dossier ; un projet ouvert depuis Drive reste lié à son fichier (idéal pour passer d’un ordinateur à l’autre). S’il existe déjà dans ce navigateur, on choisit de le remplacer ou de l’ouvrir comme copie.
- **Conflits** : si le fichier a été modifié sur Drive depuis un autre appareil, l’envoi automatique s’arrête (☁ Conflit) et un enregistrement manuel demande confirmation avant d’écraser.

Rien ne passe par un serveur : le navigateur parle directement à Google (Google Identity Services + API Drive v3). La portée demandée est `drive.file` : l’application ne voit que les fichiers qu’elle a créés ou que vous lui avez montrés avec le sélecteur Google, jamais le reste de votre Drive. La session Google dure une heure ; ensuite, la barre d’état affiche « ☁ Reconnecter ».

### Configurer la connexion (une seule fois)

Google exige un **identifiant client OAuth** propre au site :

1. Sur [console.cloud.google.com](https://console.cloud.google.com/), créez un projet et activez **Google Drive API** (et **Google Picker API** si vous voulez pouvoir choisir un dossier ou un fichier existant).
2. **Écran de consentement OAuth** : type « Externe », ajoutez la portée `.../auth/drive.file`, et vos adresses comme utilisateurs test (ou publiez l’application ; `drive.file` ne demande pas de vérification par Google).
3. **Identifiants → Créer des identifiants → ID client OAuth → Application Web**, avec comme **origine JavaScript autorisée** l’adresse du site (ex. `https://votre-nom.github.io` et `http://localhost:8000`).
4. Collez l’ID client dans la fenêtre Google Drive (Configuration…). Pour que les visiteurs n’aient rien à saisir, renseignez plutôt `DEFAULT_CLIENT_ID` en haut de `js/drive.js`.
5. Facultatif : une **clé d’API** (Identifiants → Clé API, restreinte à Google Picker API et à votre site) active les boutons « Choisir un dossier existant… » et « Parcourir Drive… » (`DEFAULT_API_KEY` dans `js/drive.js`, ou dans la fenêtre).

La connexion ne fonctionne pas depuis `file://` : servez le site en http(s).

## Raccourcis

`Ctrl+K` aller à… · `Ctrl+F` / `Ctrl+H` rechercher / remplacer · `Ctrl+S` enregistrer · `Alt+↑/↓` document précédent / suivant · `Ctrl+\` plan · `Ctrl+.` widgets · `Ctrl+Maj+F` zen · `Ctrl+Maj+E` exporter · `Ctrl+1…9` élément · `F1` aide. Maintenir `Ctrl` affiche les numéros des éléments dans la barre d’outils.

## Lancer / publier

C’est un site statique : servez le dossier en **http(s)** (les lecteurs YouTube refusent de jouer depuis `file://`).

```sh
python3 -m http.server   # puis http://localhost:8000
```

GitHub Pages : **Settings → Pages → Deploy from a branch**, branche par défaut, dossier `/ (root)`.

## Structure

| Fichier | Rôle |
| --- | --- |
| `js/modes.js` | Définition des modes : éléments, enchaînements Entrée / Tab, détection automatique, plan, modèles de départ. |
| `js/editor.js` | Éditeur riche (contenteditable) : barre d’outils, clavier, autocomplétion, typographie, collage nettoyé, annotations, estimations. |
| `js/comics.js` | Bande dessinée : mode, numérotation des planches / cases / bulles, avertissements, lecture de scripts en texte, script de lettrage. |
| `js/graph.js` | Dialogues interactifs : mini-langage de conditions et d’effets, graphe, inspecteur, mode test, exports Ink / Yarn / JSON. |
| `js/projects.js` | Modèle de données (classeur, fiches, instantanés) et persistance IndexedDB. |
| `js/nav.js` | Panneau Plan / Scènes / Fiches / Infos et tableau de liège. |
| `js/fountain.js`, `js/exporter.js` | Format Fountain, exports, impression, imports. |
| `js/find.js`, `js/palette.js` | Rechercher / remplacer, palette de commandes. |
| `js/drive.js` | Google Drive : connexion, dossier, enregistrement, envoi automatique, chargement, conflits. |
| `js/widgets.js`, `js/music.js`, `js/audio.js` | Widgets, lecteur de musique et ambiances (inspirés de *solitaire n’ chill*). |
| `js/app.js`, `js/settings.js`, `js/util.js` | Application, préférences et statistiques, utilitaires. |

Tests : `node tests/logic.test.js` (sans dépendance) `node tests/app.test.js`, `node tests/comics.test.js` et `node tests/drive.test.js` (de bout en bout dans Chromium avec un faux Google, nécessitent `npm i playwright`).
