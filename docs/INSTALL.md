# Installer RoadToFeb27, pas à pas

Compte environ 30 minutes en tout, à faire une seule fois, **à la maison** : le Mac et l'iPhone
doivent être sur le même Wi-Fi. Chaque étape se termine par un « ✅ Vérifie » : si c'est bon, passe à la suivante.

**Ce qu'il te faut :** ton Mac, ton iPhone (et l'iPad si tu veux), tes identifiants Garmin, et les apps
Liftosaur et Yazio sur l'iPhone.

---

## Étape 1 — Ouvrir le Terminal (1 min)

Sur le Mac : `Cmd` + `Espace`, tape **Terminal**, puis `Entrée`.
Pour chaque commande ci-dessous : copie-la, colle-la dans le Terminal (`Cmd` + `V`), puis `Entrée`.
Attends que la ligne de saisie revienne avant de passer à la suivante.

## Étape 2 — Installer les outils (5 à 10 min)

1. Homebrew, le gestionnaire d'outils du Mac. Saute cette commande si `brew -v` affiche déjà un numéro de version.
   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```
   Le Terminal demande le **mot de passe de ta session Mac** : rien ne s'affiche pendant que tu tapes, c'est normal.
   À la fin, si Homebrew affiche « Next steps » avec deux commandes `echo … >> ~/.zprofile` et `eval …`,
   copie-colle-les aussi.

2. Python et l'outil GitHub :
   ```bash
   brew install python@3.12 gh tesseract
   ```

(`tesseract` sert à lire une capture d'écran de Yazio, plan B si Santé reste vide.)

✅ Vérifie : `python3.12 --version` affiche `Python 3.12.…`.

## Étape 3 — Se connecter à GitHub (2 min)

```bash
gh auth login --web --git-protocol https && gh auth setup-git
```
Réponds **GitHub.com**. Le Terminal affiche un code à 8 caractères et ouvre le navigateur :
colle le code, puis valide.

✅ Vérifie : `gh auth status` affiche « Logged in ».

## Étape 4 — Installer l'app (3 min)

```bash
gh repo clone leopolddessard35-a11y/rodtofeb27 ~/RoadToFeb27 && ~/RoadToFeb27/run.sh install
```

Cette commande :
- installe tout ce qu'il faut ;
- lance l'app à chaque démarrage du Mac, et la met à jour toute seule depuis GitHub ;
- crée le dossier **iCloud Drive › RoadToFeb27** (pour les exports Liftosaur) ;
- te demande « Connecter Garmin maintenant ? ». Tu peux répondre **n** : c'est plus simple depuis l'app (étape 7).

Si macOS demande l'accès à « Téléchargements » ou « iCloud Drive » pour Python : **Autoriser**.

À la fin, le navigateur s'ouvre sur l'app, et le Terminal affiche l'adresse pour l'iPhone, par exemple :
```
Sur l'iPhone : http://MacBook-de-Leo.local:8000   (ou http://192.168.1.23:8000)
```
**Note cette adresse.**

✅ Vérifie : l'app s'affiche sur le Mac avec l'écran « Bienvenue ».

## Étape 5 — Le premier lancement (2 min)

Dans l'app, l'accueil compte 4 écrans :
1. **Bienvenue** : la philosophie (2 séances par semaine suffisent, rien ne « casse »).
2. **Tes objectifs** : ton objectif calorique **Yazio** (le même chiffre), ton poids, tes protéines (proposées à 1,8 g/kg).
3. **Ta semaine** : les soirs sans séance (mercredi et jeudi par défaut). Ces soirs-là, l'app propose seulement 20 min de renfo au poids du corps.
4. **Prochaines étapes**.

Ensuite, l'écran **Aujourd'hui** affiche la carte **« Bien démarrer »**. Chaque ligne ouvre un tutoriel.
Les étapes suivantes de ce guide sont les mêmes.

## Étape 6 — L'app sur l'iPhone et l'iPad (1 min par appareil)

1. Sur l'iPhone, ouvre **Safari** (pas Chrome) et tape l'adresse notée à l'étape 4.
2. Touche **Partager** (le carré avec une flèche), puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. Lance l'app depuis la nouvelle icône : elle s'ouvre en plein écran.

Fais pareil sur l'iPad.

✅ Vérifie : dans « Bien démarrer », la ligne « App sur l'écran d'accueil » est cochée (depuis l'icône).

Safari signale cette adresse `http://` comme « non sécurisée » et met quelques secondes à s'ouvrir.
Pour une adresse `https://` sans avertissement, suis [`docs/TAILSCALE.md`](TAILSCALE.md) (10 min, facultatif).

## Étape 7 — Connecter Garmin (1 min)

Dans l'app : **Bien démarrer › Garmin connecté**, ou bien **Réglages › Garmin**.
1. Entre ton e-mail et ton mot de passe Garmin Connect, puis **Se connecter**.
2. Si Garmin envoie un code (e-mail ou SMS), entre-le, puis **Valider le code**.

Le mot de passe sert une seule fois et n'est jamais enregistré : seul un jeton reste sur le Mac, dans `data/`.
Le Mac récupère ensuite 30 jours d'historique, puis se met à jour toutes les heures (poids, pas, sommeil, Body Battery).

Plan B si ça bloque : `~/RoadToFeb27/run.sh garmin-login` dans le Terminal.

✅ Vérifie : **Réglages › Garmin** affiche « Connecté », et la tuile **Récup** affiche ton sommeil.

## Étape 8 — Coller le programme dans Liftosaur (5 min)

Le programme est prêt : 3 séances haut du corps en rotation, plus un renfo de 20 min pour les soirs légers.

| Séance | Contenu |
|---|---|
| **Haut A · Poussée** | développé incliné, développé militaire, développé couché, élévations latérales, extensions triceps, gainage |
| **Haut B · Tirage** | tractions, rowing un bras, rowing incliné, oiseau, curl marteau, relevés de genoux |
| **Haut C · Volume** | incliné, chin-ups, Arnold press, rowing, élévations élastique, curl, triceps élastique, crunch |
| **Renfo PDC 20 min** | pompes, pike push-ups, pompes diamant, oiseau élastique, gainages |

Zéro exercice de jambes, zéro cardio. Fourchettes de 6 à 10 reps sur les exercices lourds.

1. Dans l'app : **Réglages › Programme** (ou **Bien démarrer › Programme**), puis **Copier le programme**.
   Si tu le fais sur le Mac, envoie-toi le texte sur l'iPhone par AirDrop ou Notes. Tu peux aussi ouvrir l'app directement sur l'iPhone.
2. Dans **Liftosaur** : onglet **Programme**, puis **Créer un programme**, nommé « RoadToFeb27 ».
3. Passe en édition texte (**Full program**), efface le contenu, colle, puis enregistre.
4. Choisis ce programme comme programme actif.
5. Ajuste les charges de départ : elles sont prudentes. Ensuite, Liftosaur fait progresser tout seul
   (une rep de plus par séance, puis +2 kg quand le haut de la fourchette est atteint partout).

Le fichier source est `liftosaur/programme-roadtofeb27.txt`.

Semaine type proposée : **lundi A, mardi B, mercredi et jeudi renfo léger (facultatif), vendredi C**, week-end en bonus.
L'ordre compte plus que le jour : l'app suit la rotation A → B → C.

## Étape 9 — Envoyer tes séances Liftosaur (30 s après chaque séance)

Sur l'iPhone, après la séance :
1. Liftosaur › **Réglages** › **Exporter en CSV** (ou **Sauvegarde JSON** : les deux marchent).
2. **Enregistrer dans Fichiers** › **iCloud Drive** › **RoadToFeb27** › Enregistrer.

Le Mac l'importe en moins de 5 minutes. Réimporter le même fichier ne crée jamais de doublon :
tu peux exporter tout l'historique à chaque fois.

✅ Vérifie : l'onglet **Entraînement** affiche la séance, et la tuile **Prochaine séance** affiche tes cibles
(par exemple « 20 kg × 9 »).

## Étape 10 — Yazio : une capture par jour (2 min)

1. Sur le Mac : `brew install tesseract` (une seule fois, c'est lui qui lit la capture).
2. Chaque soir dans Yazio : ouvre le **Journal**, fais une capture d'écran du résumé (calories et macros).
3. Dans l'app : onglet **Nutrition › Importer une capture de Yazio**, choisis la capture. L'app lit les chiffres
   et n'enregistre pas la photo.

✅ Vérifie : l'onglet **Nutrition** affiche la tuile **Aujourd'hui** (kcal, P, G, L).

## Étape 11 — Widget et rappel pesée (facultatif, 8 min)

- **Widget** sur l'écran d'accueil (jours restants, séance du jour, semaine, calories) avec l'app gratuite
  **Scriptable** : dans l'app, Réglages › Guides › **Widget** › Copier le script, puis suivre les 5 étapes.
- **Rappel pesée** : une notification à 7 h 30 seulement si aucune pesée depuis 3 jours.
  Réglages › Guides › **Rappel pesée**.

Détails : [`widgets/README.md`](../widgets/README.md).

## Étape 12 — Code d'accès (recommandé, 2 min)

Sans code, toute personne sur le même Wi-Fi que le Mac peut ouvrir l'app et exporter tes données.
Dans l'app : **Réglages › Code d'accès**, choisis 4 à 8 chiffres. Chaque appareil le demande une seule fois, puis s'en souvient.

- Sur le Mac, ouvre l'app avec `http://localhost:8000` : elle ne demande jamais le code.
- **Après avoir activé le code**, recopie une fois les adresses qui portent une clé : celle du rappel pesée (Réglages › Guides) et le script du widget (Guides › Widget).
  Tant que tu n'as pas de code, rien ne change.
- Code oublié : `~/RoadToFeb27/run.sh access-reset` sur le Mac, puis redéfinis-en un.
- La connexion Garmin (mot de passe) n'est acceptée que depuis le Mac ou via l'adresse `https://` de Tailscale.

---

## Au quotidien

- **Aujourd'hui** montre la séance du jour, ou « soir léger » le mercredi et le jeudi avec le bouton **Renfo 20 min fait**.
- **Jour sans** (fatigue, stress) : choisis **Le minimum** (10 pompes + 30 s de gainage) ou **Repos validé**.
  Un jour sans par semaine compte dans « semaine tenue ».
- **Prochaine séance** : la cible de chaque exercice clé.
- **Calories** : le chiffre du jour, ce qui manque, et le conseil d'ajustement sur 7 jours.
- **À vérifier** (orange) : apparaît seulement si Garmin, Liftosaur, Yazio ou la sauvegarde se taisent depuis quelques jours.
- **Record** 🏆 : une carte quand tu bats ta meilleure performance sur un exercice clé.
- **Bilan de la semaine** : le dimanche et le lundi, le résumé de la semaine et l'objectif de la suivante.
- **Étapes** : +1/+2/+3 kg, 10 à 75 séances, semaines tenues, jours actifs, records. Une étape acquise le reste.
- **Importer une capture de Yazio** (onglet Nutrition) : L'app lit calories et macros sur une capture du Journal, sans garder la photo.
- **Exporter** tes données : Réglages › Sauvegarde › Exporter (zip de CSV).

## Le Mac doit-il rester allumé ?

L'app tourne sur le Mac : s'il dort, l'iPhone ne la joint plus (rien n'est perdu, tout se rattrape au réveil).
Pour qu'elle reste joignable : **Réglages Système › Batterie › Options** (ou **Économiseur d'énergie**),
puis active **« Empêcher la suspension automatique lorsque l'écran est éteint »** quand le Mac est branché.

## Si le Mac ne voit pas tes fichiers iCloud

Symptôme : Réglages › Liftosaur affiche « Dernier import auto : jamais » alors que le fichier est bien dans
iCloud Drive › RoadToFeb27. macOS interdit souvent aux programmes lancés tout seuls de lire iCloud Drive.
Sur le Mac, lance `./run.sh disk-access` et suis les 3 étapes (Accès complet au disque), puis relance l'app.
En attendant, « Choisir l'export » dans Réglages › Liftosaur importe le fichier directement.

## En déplacement

- Sans le Mac, tu ne perds rien. Fais tes séances dans Liftosaur et exporte-les dans iCloud comme d'habitude.
  Importe tes captures Yazio au retour, jour par jour.
- Pour consulter l'app loin de chez toi, installe **Tailscale** : voir [`docs/TAILSCALE.md`](TAILSCALE.md).

## En cas de souci

| Problème | Solution |
|---|---|
| « App injoignable » sur l'iPhone | Même Wi-Fi que le Mac ? Mac réveillé ? Essaie l'adresse avec l'IP (`http://192.168.…:8000`). |
| Garmin « À connecter » | Réglages › Garmin, puis reconnecte-toi (le jeton expire environ une fois par an). |
| Une séance n'apparaît pas | Réglages › Liftosaur › **Vérifier maintenant**, ou dépose le fichier dans la zone d'import. |
| Relancer l'app | `~/RoadToFeb27/run.sh autostart-off` puis `~/RoadToFeb27/run.sh autostart` |
| Restaurer une sauvegarde | Voir le README, section **Données**. |
