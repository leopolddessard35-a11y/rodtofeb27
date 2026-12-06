# RoadToFeb27 — Document de conception

*6 décembre 2026 · 57 jours avant le 1er février 2027*

## 1. Pourquoi

Piloter une prise de muscle sec du haut du corps jusqu'au départ en voyage début février 2027.
Le vrai problème n'est pas technique : l'utilisateur a toujours eu du mal à **tenir dans la durée**,
à **prendre du poids** et surtout à **le garder**. L'app doit donc :

- rendre la régularité visible et gratifiante ;
- rendre le « minimum syndical » facile les jours chargés et en déplacement ;
- lisser le bruit (poids quotidien, semaines moins cadrées) pour ne montrer que la tendance ;
- donner une seule action claire quand il faut ajuster (± 150 kcal), jamais une liste de reproches.

**Réalisme du calendrier.** 8 semaines × 0,25–0,4 kg/sem ≈ +2 à +3 kg de tendance au mieux, et
4–5 cycles d'ajustement calorique seulement. *Garder ce qui est pris* compte autant que *prendre*.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Une page web servie par le Mac, utilisable sur Mac (navigateur) et iPhone (Safari, icône sur l'écran d'accueil).
- Synchro Garmin automatique (poids, pas, calories actives, sommeil, Body Battery) sans 2FA à chaque fois.
- Import Liftosaur (CSV) par glisser-déposer, dédupliqué.
- Log d'une séance de compensation en 1 clic, rattrapable après coup (choix de la date).
- Volume hebdomadaire en séries effectives par muscle : Pecs, Dos, Épaules, Bras, Abdos.
- Recommandation calorique + consolidation des paliers.
- Dashboard : compte à rebours, courbe de tendance, semaines tenues, progression des 4 exercices clés, alerte de stagnation bienveillante.

**Non-objectifs (MVP)**
- Pas d'app native iOS, pas d'App Store, pas d'hébergement cloud, pas de comptes utilisateurs.
- Pas de programmation d'entraînement (Liftosaur reste l'outil de séance).
- Pas de suivi du bas du corps ni du cardio (repos complet de l'ischio-jambier gauche).

**Anti-objectifs (échec même si « ça marche »)**
- Un écran rouge, un streak quotidien qui « casse », un ton culpabilisant.
- Le poids du jour mis en avant au lieu de la tendance.
- Une recommandation qui change toutes les 3 jours.
- Une interface qui demande de réfléchir pour logger une mini-séance.

## 3. Contraintes

- Matériel : barre de traction, banc, élastiques, haltères réglables jusqu'à 2 × 32 kg.
- Zéro exercice bas du corps, zéro cardio (réglage `lower_body_rest = true`, modifiable plus tard).
- Le Mac voyage avec l'utilisateur pendant les fêtes : le serveur est toujours « avec lui ».
- Usage local : données sur le Mac, en SQLite, rien sur Internet.
- macOS (Apple Silicon ou Intel), Python 3.11+, Node 20+ (pour compiler le frontend uniquement).

## 4. Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **A. Serveur sur le Mac + page web (Safari sur iPhone)** — *retenue* | Rien à installer sur le téléphone, une seule base, Garmin tourne là où est le jeton | Le téléphone doit joindre le Mac |
| B. App native iOS | Hors ligne complet | Énorme surcoût, compte développeur, inutile ici |
| C. Hébergement cloud | Accessible partout | Contraire au « local », données de santé en ligne, Garmin plus fragile |

**Joindre le Mac depuis l'iPhone.** Par défaut : même Wi-Fi, adresse `http://<nom-du-mac>.local:8000`.
Option recommandée en déplacement : **Tailscale** (gratuit, installé une fois sur Mac + iPhone) ; une
adresse unique qui marche partout, même sur un Wi-Fi d'hôtel qui isole les appareils. Filet de
sécurité dans tous les cas : toute saisie (compensation, nutrition manuelle) accepte une date passée.

## 5. Architecture

```
RoadToFeb27/
├── backend/
│   ├── pyproject.toml
│   ├── app/
│   │   ├── main.py              # FastAPI ; sert aussi frontend/dist sur le même port
│   │   ├── config.py            # chemins, date cible, réglages
│   │   ├── db.py, models.py     # SQLModel / SQLite
│   │   ├── routers/             # dashboard, imports, workouts, nutrition, garmin, settings
│   │   ├── services/
│   │   │   ├── garmin_sync.py
│   │   │   ├── liftosaur_import.py
│   │   │   ├── yazio_import.py
│   │   │   ├── muscles.py           # muscles Liftosaur → 5 groupes
│   │   │   ├── volume.py
│   │   │   ├── calorie_engine.py
│   │   │   ├── progression.py
│   │   │   └── consistency.py
│   │   └── data/
│   │       ├── exercise_overrides.yaml  # corrections manuelles du mapping
│   │       └── compensation_presets.yaml
│   ├── scripts/
│   │   ├── garmin_login.py      # 1re connexion interactive (2FA) → jetons garth
│   │   └── garmin_sync.py       # synchro en ligne de commande
│   └── tests/
├── frontend/                    # Vite + React + TypeScript, mobile d'abord
│   ├── public/manifest.json, icônes
│   └── src/pages, src/components
├── macos/com.roadtofeb27.plist  # lancement automatique à l'ouverture de session (launchd)
├── shortcuts/yazio_shortcut.md  # recette pas à pas du Raccourci iOS
├── data/                        # roadtofeb27.sqlite, garth_tokens/ (git-ignorés)
├── run.sh                       # compile le frontend si besoin, lance uvicorn 0.0.0.0:8000
└── README.md                    # installation en 5 étapes, en français
```

## 6. Sources de données

### 6.1 Garmin Connect
- Bibliothèque `garminconnect` (utilise `garth`). `scripts/garmin_login.py` demande e-mail, mot de passe
  et code 2FA **une seule fois**, puis enregistre les jetons dans `data/garth_tokens/`. Le mot de passe
  n'est jamais stocké.
- Synchro : au démarrage du serveur, via le bouton « Synchroniser » et automatiquement une fois par
  heure tant que le serveur tourne. Récupère les 14 derniers jours (rattrape les jours manqués), upsert
  par date.
- Si les jetons expirent : bannière neutre « Reconnexion Garmin nécessaire » avec la commande à lancer.
  L'app continue de fonctionner avec les données existantes.
- Champs : poids (kg), pas, calories actives, durée et score de sommeil, Body Battery max/min.

### 6.2 Liftosaur (format vérifié dans le code source de Liftosaur)
Export CSV, une ligne par série. Colonnes utilisées :
`Workout DateTime`, `Exercise`, `Is Warmup Set?`, `Completed Reps`, `Completed RPE`,
`Completed Weight Value`, `Completed Weight Unit` (lb/kg → converti en kg), `Target Muscles`,
`Synergist Muscles`, `Notes`, `Completed Set Time Seconds` (gainage).
- Une séance = un `Workout DateTime` distinct → clé de déduplication naturelle.
- Ré-importer l'export complet est sûr : les séances déjà connues sont ignorées.
- Séries sans `Completed Reps` (non réalisées) ignorées.
- Le fichier entier est aussi haché (`import_log`) pour signaler « déjà importé ».
- Import JSON : hors MVP (le CSV couvre tout le besoin).

### 6.3 Yazio
Yazio écrit les calories et macros dans Apple Santé. Un **Raccourci iOS** lit les 14 derniers jours
(énergie alimentaire, protéines, glucides, lipides) et les envoie en POST à `/api/nutrition/ingest`.
Format :
```json
{"days": [{"date": "2026-12-05", "kcal": 2850, "protein_g": 150, "carbs_g": 340, "fat_g": 90}]}
```
Upsert par date. Repli : formulaire de saisie manuelle (jour ou moyenne de la semaine).
Un jour à 0 kcal est traité comme « non loggé », pas comme un jeûne.

## 7. Base de données (SQLite)

```sql
CREATE TABLE daily_metrics (date TEXT PRIMARY KEY, weight_kg REAL, steps INTEGER,
  active_kcal INTEGER, sleep_seconds INTEGER, sleep_score INTEGER,
  body_battery_high INTEGER, body_battery_low INTEGER, synced_at TEXT NOT NULL);

CREATE TABLE nutrition_days (date TEXT PRIMARY KEY, kcal INTEGER, protein_g REAL,
  carbs_g REAL, fat_g REAL, source TEXT CHECK (source IN ('yazio_shortcut','manual')),
  imported_at TEXT NOT NULL);

CREATE TABLE exercises (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL,
  is_key_lift INTEGER DEFAULT 0, is_lower_body INTEGER DEFAULT 0);

CREATE TABLE exercise_muscles (exercise_id INTEGER REFERENCES exercises(id),
  muscle TEXT CHECK (muscle IN ('pecs','dos','epaules','bras','abdos')),
  factor REAL NOT NULL, PRIMARY KEY (exercise_id, muscle));

CREATE TABLE workouts (id INTEGER PRIMARY KEY, date TEXT NOT NULL, started_at TEXT,
  source TEXT CHECK (source IN ('liftosaur','compensation','manual')),
  dedup_key TEXT UNIQUE NOT NULL, label TEXT, notes TEXT);

CREATE TABLE sets (id INTEGER PRIMARY KEY,
  workout_id INTEGER REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id INTEGER REFERENCES exercises(id), set_index INTEGER NOT NULL,
  weight_kg REAL, reps INTEGER, rpe REAL, duration_s INTEGER,
  is_warmup INTEGER DEFAULT 0, effort TEXT CHECK (effort IN ('hard','easy')),
  UNIQUE (workout_id, exercise_id, set_index));

CREATE TABLE calorie_targets (id INTEGER PRIMARY KEY, effective_from TEXT NOT NULL,
  kcal INTEGER NOT NULL, protein_g INTEGER, reason TEXT);

CREATE TABLE recommendations (id INTEGER PRIMARY KEY, created_on TEXT NOT NULL,
  kind TEXT CHECK (kind IN ('increase','decrease','hold','consolidate','insufficient_data')),
  delta_kcal INTEGER, trend_kg_per_week REAL, message TEXT,
  status TEXT DEFAULT 'pending');   -- pending / applied / dismissed

CREATE TABLE import_log (id INTEGER PRIMARY KEY, source TEXT, filename TEXT,
  file_hash TEXT UNIQUE, rows_added INTEGER, rows_skipped INTEGER, imported_at TEXT);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
```
Paliers, semaines tenues et tendances sont **calculés**, pas stockés.
Réglages initiaux (écran de premier lancement, 3 champs) : objectif kcal Yazio actuel, objectif
protéines (proposé : 1,8 g/kg), poids de départ si Garmin n'en a pas encore.

## 8. Règles métier

### 8.1 Groupes musculaires et volume
- Mapping des muscles Liftosaur → 5 groupes : Pectoralis → pecs ; Latissimus, Trapezius, Rhomboids,
  Teres → dos ; Deltoid → épaules ; Biceps, Triceps, Brachialis, Brachioradialis → bras ;
  Rectus Abdominis, Obliques, Transverse → abdos. Autres muscles (jambes, fessiers…) ignorés.
- Muscle cible → facteur 1,0 ; synergiste → 0,5 ; par groupe on garde **le max** (pas la somme).
- `exercise_overrides.yaml` peut corriger un exercice précis.
- **Série effective** = série non-échauffement avec reps > 0 (RPE ≥ 6 si renseigné).
  Compensation : `hard` = 1 série, `easy` = 0,5.
- Volume hebdo (lundi → dimanche) = Σ séries effectives × facteur, par groupe.
- Repères affichés (pas des objectifs imposés) : 10–20 séries / muscle / semaine.

### 8.2 Séances de compensation
- Bouton visible en permanence sur l'accueil mobile. 1 clic = un préréglage, enregistré tout de suite,
  avec « Annuler » pendant quelques secondes et possibilité d'ajuster après (± séries, date).
- Préréglages (YAML, modifiables) :
  - **Express 10 min** : 3 × pompes, 2 × gainage.
  - **Complète 25 min** : 3 × pompes, 2 × pompes diamant, 2 × pike push-ups, 3 × crunchs/relevés de jambes, 2 × gainage.
  - **Élastique** : 3 × rowing élastique, 2 × face pull, 2 × curl élastique, 2 × pompes.
- Mapping : pompes → pecs 1, épaules 0,5, bras 0,5 ; diamant → bras 1, pecs 0,5 ; pike → épaules 1,
  bras 0,5 ; rowing / face pull élastique → dos 1 (face pull : épaules 1, dos 0,5) ; curl → bras 1 ;
  gainage / crunch → abdos 1.
- Une séance de compensation compte comme une séance à part entière pour la régularité.

### 8.3 Régularité (sans streak qui casse)
- **Semaine tenue** = au moins 2 séances (salle ou compensation, toute taille).
- Affichage : « X semaines tenues sur Y depuis le début », grille des semaines (vert = tenue,
  gris = pas encore / non tenue, jamais rouge), compteur de jours actifs du mois.
- Message du jour selon le contexte : lundi « nouvelle semaine », semaine tenue « c'est dans la
  poche », jour chargé « une Express de 10 min suffit pour cocher la semaine ».

### 8.4 Moteur calorique (évalué chaque jour, recommandations au plus tous les 10 jours)
1. Tendance = moyenne mobile 7 jours du poids (jours sans pesée ignorés).
2. Pente = régression linéaire de la tendance sur les 14 derniers jours → kg/semaine.
3. `insufficient_data` si moins de 5 pesées sur les 10 derniers jours (aucun reproche).
4. Pause de 10 jours après toute recommandation appliquée.
5. Règles :
   - pente > +0,4 kg/sem → **−150 kcal** (« ça monte un peu vite, on lisse »).
   - pente < +0,1 kg/sem sur 10 jours **et** moyenne kcal loggée ≥ objectif − 100 → **+150 kcal**.
   - pente < +0,1 kg/sem mais objectif non atteint → `hold` : « ton objectif suffit, voici 3 façons
     faciles de l'atteindre » (pas de hausse de l'objectif).
   - données Yazio insuffisantes (< 4 jours sur 7) → décision sur le poids seul, avec mention.
   - sinon → `hold` (« tu es dans la bonne zone »).
6. Si la moyenne de pas sur 7 jours dépasse celle des 28 jours de +3000, ce sera mentionné comme cause possible.
7. Les recommandations se valident (« Fait dans Yazio ») ou s'ignorent ; valider crée une nouvelle
   ligne dans `calorie_targets`.

### 8.5 Paliers et consolidation
- **Palier** = niveau de tendance arrondi à 0,5 kg, tenu ≥ 14 jours (tendance ≥ ce niveau).
- Le plus haut palier tenu est affiché comme acquis (« 64,5 kg : tenu depuis 18 jours »).
- Si la tendance passe > 0,5 kg sous le dernier palier → `consolidate` : message doux
  « retour vers ton palier » + proposition +100 kcal temporaire. Jamais d'alarme.
- Courbe : tendance en trait épais, pesées du jour en petits points pâles, paliers en lignes de fond.

### 8.6 Progression et stagnation
- Exercices clés : développé incliné haltères, tractions, élévations latérales, rowing haltère
  (identifiés par nom Liftosaur, modifiable dans les réglages).
- Par séance : meilleur 1RM estimé (Epley : poids × (1 + reps/30)) ; tractions : poids du corps
  (dernier poids Garmin) + lest.
- **Stagnation** = 2 séances consécutives sans dépasser le meilleur 1RM estimé des séances précédentes.
  Message : « Plateau sur X — normal. Piste : vise +1 rep sur la dernière série avant de monter la
  charge. » Une seule alerte à la fois, masquable.
- Détection d'un exercice bas du corps dans un import : note neutre, rien de bloquant.

## 9. Interface (mobile d'abord, 4 onglets)

```
┌──────────────────────────────┐
│ J-57 · Février 2027           │
│ ▸ 6 semaines tenues sur 7     │
│ [ + Séance compensation ]     │  ← gros bouton, toujours là
│ Tendance 64,8 kg (+0,3/sem)   │
│  ╭─────────╮ courbe lissée     │
│ Conseil : rien à changer ✓    │
│ Volume semaine : Pecs 12 ...  │
└──────────────────────────────┘
 Accueil · Entraînement · Nutrition · Réglages
```
- **Accueil** : compte à rebours, régularité, bouton compensation, tendance + palier, conseil
  calorique, volume de la semaine.
- **Entraînement** : volume par muscle (8 semaines), graphiques des 4 exercices clés, historique.
- **Nutrition** : kcal et protéines vs objectif (moyenne 7 jours), historique des objectifs, saisie manuelle.
- **Réglages** : import Liftosaur (glisser-déposer, ou sélection de fichier sur iPhone), état Garmin
  + bouton synchro, objectifs, exercices clés.

## 10. Dépendances

**Python ≥ 3.11** : fastapi, uvicorn[standard], sqlmodel, pydantic-settings, python-multipart,
garminconnect (inclut garth), pyyaml. Tests : pytest, httpx.
**Node ≥ 20** : react, react-dom, react-router-dom, @tanstack/react-query, recharts ;
dev : vite, @vitejs/plugin-react, typescript. CSS simple, pas de framework.

## 11. Laissé au développeur
- Détail visuel (couleurs, typographie) dans l'esprit calme et encourageant.
- Fréquence exacte de synchro Garmin (1 h par défaut).
- Textes exacts des messages, en respectant le ton défini en 1 et 8.
- Données fictives (`scripts/seed_demo.py`) pour développer et tester sans compte Garmin.

## 12. Validation
- Tests unitaires : parseur Liftosaur (fichier d'exemple officiel), déduplication, volume, moteur
  calorique (cas stagnation, montée rapide, données manquantes, pause), paliers, stagnation.
- Vérification manuelle : rendu iPhone (largeur 375 px) et Mac, via captures d'écran.
- Non testable ici : connexion Garmin réelle (à faire sur le Mac de l'utilisateur au premier lancement).
