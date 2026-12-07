# RoadToFeb27

Ton tableau de bord de prise de muscle sec jusqu'au **1er février 2027**.
Tourne sur ton Mac, s'ouvre dans le navigateur du Mac et dans Safari sur l'iPhone. Aucune app à installer.

Chaque écran est une grille de tuiles. Touche une tuile pour ouvrir le détail (graphique et explications).

- **Aujourd'hui** : compte à rebours (cadran), « Bien démarrer » (tutoriels de connexion), la séance du jour
  ou le soir léger (mer./jeu. : renfo 20 min), **Jour sans** (minimum ou repos validé), prochaine séance avec
  la cible de chaque exercice, semaine (2 séances = tenue, jours actifs), poids, calories du jour
  (+ « Ravitaillement » le soir), récup, alerte si une source se tait, record du moment 🏆,
  bilan du dimanche, étapes jusqu'au 1er février.
- **Entraînement** : volume par muscle, les 4 exercices clés (1RM estimé + prochaine cible), programme Liftosaur à copier, séances.
- **Nutrition** : calories, protéines, glucides et lipides du jour et sur 7 jours, jours notés, ajout manuel.
- **Réglages** : Liftosaur (CSV ou JSON), Garmin (connexion dans l'app), objectifs, ma semaine, programme, Yazio,
  guides, sauvegarde, apparence.

## Installation sur le Mac (≈ 10 min, une seule fois)

👉 **Guide complet pas à pas (Mac, iPhone, Garmin, Liftosaur, Yazio) : [`docs/INSTALL.md`](docs/INSTALL.md).** Résumé :

Copie-colle ces lignes une par une dans le **Terminal** :

1. Homebrew (si tu ne l'as pas déjà — vérifie avec `brew -v`) :
   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```
2. Python et l'outil GitHub :
   ```bash
   brew install python@3.12 gh
   ```
3. Connexion à GitHub (une page s'ouvre dans le navigateur, tu valides) :
   ```bash
   gh auth login --web --git-protocol https && gh auth setup-git
   ```
4. Récupérer l'app et tout installer :
   ```bash
   gh repo clone leopolddessard35-a11y/rodtofeb27 ~/RoadToFeb27 && ~/RoadToFeb27/run.sh install
   ```
   Ça installe tout, lance l'app au démarrage du Mac, crée le dossier iCloud Drive
   **RoadToFeb27**, propose la connexion Garmin (code 2FA une seule fois) et ouvre l'app.

Si macOS demande l'accès à « Téléchargements » ou « iCloud Drive » pour Python : **Autoriser**
(c'est l'import automatique de Liftosaur).

### Ensuite, tout est automatique

| Quoi | Comment |
|---|---|
| **Mises à jour de l'app** | Le Mac récupère seul les nouvelles versions depuis GitHub (au démarrage puis toutes les 6 h) et redémarre l'app. |
| **Garmin** | Synchro au démarrage puis toutes les heures. |
| **Programme** | 3 séances haut du corps + renfo 20 min, prêtes à coller dans Liftosaur : [`liftosaur/programme-roadtofeb27.txt`](liftosaur/programme-roadtofeb27.txt) (ou Réglages › Programme › Copier). |
| **Liftosaur** | Sur l'iPhone : Liftosaur → exporter en CSV ou sauvegarde JSON → **Enregistrer dans Fichiers → iCloud Drive → RoadToFeb27**. Le Mac l'importe dans les 5 min. (Un export enregistré dans Téléchargements du Mac marche aussi.) |
| **Yazio** | Une capture d'écran du Journal par jour, importée depuis l'onglet Nutrition (lue sur le Mac, photo non gardée). |
| **Widget + rappel pesée** | Widget d'écran d'accueil (Scriptable) et notification du matin si pas de pesée depuis 3 jours : [`widgets/README.md`](widgets/README.md). |

### Sur l'iPhone

Ouvre dans Safari l'adresse affichée à la fin de l'installation (`http://<nom-du-mac>.local:8000`),
puis **Partager → Sur l'écran d'accueil**. Apparence claire ou sombre : automatique (suit l'iPhone),
réglable dans **Réglages → Apparence**.

## Commandes utiles

| Commande | Effet |
|---|---|
| `./run.sh install` | installation complète (une fois) |
| `./run.sh` | démarre l'app à la main |
| `./run.sh garmin-login` | (re)connexion Garmin avec 2FA (aussi possible dans l'app : Réglages › Garmin) |
| `./run.sh garmin-sync 30` | resynchronise 30 jours |
| `./run.sh autostart` / `autostart-off` | lancement automatique on/off |
| `./run.sh demo` | version démo (données fictives, port 8001, séparée des tiennes) |
| `./run.sh test` | lance les tests de l'app (Python) |
| `cd frontend && npm test` | tests de l'interface |
| `cd frontend && npm run audit:layout` | audit de mise en page sur 12 tailles d'écran (démo lancée avec `./run.sh demo`, Playwright requis, voir `frontend/e2e/layout.mjs`) |
| `.venv/bin/ruff check backend` | vérifie le style du code Python |
| `./run.sh build` | recompile l'interface (Node ≥ 20, seulement si tu modifies le frontend) |

## Données

Tout est local, dans `data/` (base SQLite + jetons Garmin ; jamais ton mot de passe).
Chaque saisie est écrite tout de suite ; les mises à jour automatiques ne touchent jamais à `data/`.

**Exporter** : Réglages › Sauvegarde › *Exporter mes données* (zip de CSV pour Numbers/Excel).

**Sauvegarde automatique** : une copie par jour dans *iCloud Drive › RoadToFeb27 › Sauvegardes*
(ou `data/backups` sans iCloud), 14 jours gardés.
**Restaurer** : `./run.sh autostart-off`, supprimer `data/roadtofeb27.sqlite-wal` et `-shm` s'ils existent, remplacer `data/roadtofeb27.sqlite` par une copie, puis `./run.sh autostart`.

## Personnaliser

- Séances de compensation : `backend/app/data/compensation_presets.yaml`
- Corriger les muscles d'un exercice : `backend/app/data/exercise_overrides.yaml`
- Conception et règles : `docs/specs/2026-12-06-roadtofeb27-design.md`

## Numéro de version

Le fichier `VERSION` (entier, +1 à chaque commit) s'affiche dans Réglages › Version, pour l'app et pour le serveur. Si les deux diffèrent, le serveur du Mac n'a pas été relancé après la mise à jour.
