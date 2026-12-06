# RoadToFeb27

Ton tableau de bord de prise de muscle sec jusqu'au **1er février 2027**.
Tourne sur ton Mac, s'ouvre dans le navigateur du Mac et dans Safari sur l'iPhone. Aucune app à installer.

Chaque écran est une grille de tuiles. Touche une tuile pour ouvrir le détail (graphique et explications).

- **Aujourd'hui** : compte à rebours (cadran), « Séance express » en un clic, semaine (2 séances = tenue),
  poids (tendance + paliers), calories (conseil à appliquer), récup (sommeil, Body Battery, pas).
- **Entraînement** : volume de la semaine par muscle (8 semaines), les 4 exercices clés (1RM estimé), séances.
- **Nutrition** : calories et protéines vs objectifs, jours notés (Yazio via Apple Santé), ajout manuel.
- **Réglages** : Liftosaur, Garmin, objectifs, Yazio, sauvegarde, apparence (Auto / Clair / Sombre, par appareil).

## Installation sur le Mac (≈ 10 min, une seule fois)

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
| **Liftosaur** | Sur l'iPhone : Liftosaur → exporter en CSV → **Enregistrer dans Fichiers → iCloud Drive → RoadToFeb27**. Le Mac l'importe dans les 5 min. (Un export enregistré dans Téléchargements du Mac marche aussi.) |
| **Yazio** | Raccourci iOS automatique chaque soir : [`shortcuts/yazio_shortcut.md`](shortcuts/yazio_shortcut.md). |

### Sur l'iPhone

Ouvre dans Safari l'adresse affichée à la fin de l'installation (`http://<nom-du-mac>.local:8000`),
puis **Partager → Sur l'écran d'accueil**. Apparence claire ou sombre : automatique (suit l'iPhone),
réglable dans **Réglages → Apparence**.

## Commandes utiles

| Commande | Effet |
|---|---|
| `./run.sh install` | installation complète (une fois) |
| `./run.sh` | démarre l'app à la main |
| `./run.sh garmin-login` | (re)connexion Garmin avec 2FA |
| `./run.sh garmin-sync 30` | resynchronise 30 jours |
| `./run.sh autostart` / `autostart-off` | lancement automatique on/off |
| `./run.sh demo` | version démo (données fictives, port 8001, séparée des tiennes) |
| `./run.sh test` | lance les tests |
| `./run.sh build` | recompile l'interface (Node ≥ 20, seulement si tu modifies le frontend) |

## Données

Tout est local, dans `data/` (base SQLite + jetons Garmin ; jamais ton mot de passe).
Chaque saisie est écrite tout de suite ; les mises à jour automatiques ne touchent jamais à `data/`.

**Sauvegarde automatique** : une copie par jour dans *iCloud Drive › RoadToFeb27 › Sauvegardes*
(ou `data/backups` sans iCloud), 14 jours gardés.
**Restaurer** : `./run.sh autostart-off`, remplacer `data/roadtofeb27.sqlite` par une copie, puis `./run.sh autostart`.

## Personnaliser

- Séances de compensation : `backend/app/data/compensation_presets.yaml`
- Corriger les muscles d'un exercice : `backend/app/data/exercise_overrides.yaml`
- Conception et règles : `docs/specs/2026-12-06-roadtofeb27-design.md`
