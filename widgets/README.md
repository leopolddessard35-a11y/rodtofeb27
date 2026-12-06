# Widget et rappel pesée (iPhone / iPad)

## Widget « Road to Feb 27 » (5 min)

Affiche les jours restants, la séance du jour (ou « soir léger »), la semaine (2 séances) et les calories du jour.
Toucher le widget ouvre l'app.

> Un widget de l'app Raccourcis ne sait afficher qu'un bouton, pas des chiffres :
> on utilise **Scriptable**, une app gratuite faite pour ça.

1. Installe **Scriptable** depuis l'App Store.
2. Dans l'app sur l'iPhone : Réglages › Guides › **Widget** › **Copier le script**
   (l'adresse de ton Mac est déjà dedans). Le fichier source est [`roadtofeb27-widget.js`](roadtofeb27-widget.js).
3. Scriptable › **+** › colle tout le script › renomme-le « RoadToFeb27 » (en haut). Touche ▶︎ pour tester.
4. Écran d'accueil › appui long › **+** › **Scriptable** › taille petite ou moyenne › Ajouter.
5. Appui long sur le widget › **Modifier le widget** › Script : **RoadToFeb27**.

Hors du Wi-Fi de la maison, le widget garde les dernières valeurs et affiche « hors ligne · 08:12 ».
iOS rafraîchit les widgets quand il veut (souvent toutes les 15 à 30 min).

Sur l'iPad : pareil (Scriptable existe aussi sur iPad).

## Rappel pesée du matin (3 min)

Une notification seulement si **aucune pesée n'est arrivée depuis 3 jours** (via Garmin : balance Index
ou poids saisi dans Garmin Connect). Sinon, rien.

1. App **Raccourcis** › **+** › nomme-le « Rappel pesée ». Ajoute dans l'ordre :
   1. **Obtenir le contenu de l'URL** : `http://MON-MAC.local:8000/api/reminders/weighin` (méthode *GET*)
   2. **Obtenir la valeur du dictionnaire** : clé `message`
   3. **Si** *Valeur du dictionnaire* · *a une valeur* :
      1. **Afficher la notification** : *Valeur du dictionnaire*
2. **Automatisation** › **+** › *Heure de la journée* › **7:30** (ou ton heure de réveil), chaque jour ›
   *Exécuter immédiatement* › **Exécuter le raccourci** « Rappel pesée ».

Exemple : « Pas de pesée depuis 4 jours. Une pesée ce matin ? À jeun, après les toilettes : 10 secondes. »

Pour tester : `http://MON-MAC.local:8000/api/reminders/weighin` dans Safari affiche `{"due": …}`.
