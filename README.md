# RoadToFeb27

Ton tableau de bord de prise de muscle sec jusqu'au **1er février 2027**.
Tourne sur ton Mac, s'ouvre dans le navigateur du Mac et dans Safari sur l'iPhone. Aucune app à installer.

- **Aujourd'hui** : compte à rebours, semaines tenues (2 séances = semaine tenue, même 2 × 10 min),
  bouton « Séance compensation » en un clic, tendance du poids et paliers, conseil calories, volume par muscle.
- **Entraînement** : volume hebdo par muscle (Liftosaur + compensation), progression des 4 exercices clés.
- **Nutrition** : calories et protéines vs objectifs (Yazio via Apple Santé).
- **Réglages** : import Liftosaur, Garmin, objectifs.

## Installation sur le Mac (≈ 10 min, une seule fois)

1. **Python 3.11+** : `python3 --version`. Si c'est plus ancien : `brew install python@3.12`.
2. **Démarrer** : dans le Terminal, depuis ce dossier :
   ```bash
   ./run.sh
   ```
   Le premier lancement installe tout. L'app affiche les adresses Mac et iPhone.
   Au premier affichage, elle te demande ton objectif calorique Yazio, ton poids et tes protéines.
3. **Garmin** (2FA une seule fois) : dans un autre onglet du Terminal :
   ```bash
   ./run.sh garmin-login
   ```
   Ensuite la synchro est automatique (au démarrage puis toutes les heures).
4. **Lancement automatique** (recommandé) : l'app démarre toute seule à chaque ouverture de session.
   ```bash
   ./run.sh autostart
   ```
5. **iPhone** : ouvre dans Safari l'adresse affichée (`http://<nom-du-mac>.local:8000`), puis
   **Partager → Sur l'écran d'accueil**. Ensuite, crée le Raccourci Yazio : voir
   [`shortcuts/yazio_shortcut.md`](shortcuts/yazio_shortcut.md).

Liftosaur : exporte l'historique en CSV et dépose le fichier dans **Réglages** (sur Mac ou iPhone).
Tu peux réimporter l'export complet à chaque fois, les doublons sont ignorés.

## En déplacement

Le Mac voyage avec toi : tant que le Mac et l'iPhone sont sur le même Wi-Fi, tout marche.
Si un Wi-Fi d'hôtel bloque les appareils entre eux, deux options :
- partage de connexion de l'iPhone pour le Mac, ou **Tailscale** (gratuit, Mac + iPhone) pour une adresse qui marche partout ;
- sinon, rattrape plus tard : le bouton compensation permet de choisir la date (hier, avant-hier…).

Le Mac ne doit pas être en veille pour répondre (Réglages système → Écran verrouillé / Batterie).

## Commandes utiles

| Commande | Effet |
|---|---|
| `./run.sh` | démarre l'app |
| `./run.sh garmin-login` | (re)connexion Garmin avec 2FA |
| `./run.sh garmin-sync 30` | resynchronise 30 jours |
| `./run.sh autostart` / `autostart-off` | lancement automatique on/off |
| `./run.sh demo` | version démo (données fictives, port 8001, séparée des tiennes) |
| `./run.sh test` | lance les tests |
| `./run.sh build` | recompile l'interface (Node ≥ 20, seulement si tu modifies le frontend) |

## Données

Tout est local, dans `data/` (base SQLite + jetons Garmin ; jamais ton mot de passe).
Sauvegarde = copier `data/roadtofeb27.sqlite`.

## Personnaliser

- Séances de compensation : `backend/app/data/compensation_presets.yaml`
- Corriger les muscles d'un exercice : `backend/app/data/exercise_overrides.yaml`
- Conception et règles : `docs/specs/2026-12-06-roadtofeb27-design.md`
