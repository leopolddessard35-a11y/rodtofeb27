# Plan B : envoyer une capture de Yazio

À utiliser quand Apple Santé ne reçoit pas (ou mal) les repas de Yazio. Le raccourci lit les chiffres
du résumé du Journal sur une capture d'écran, avec la reconnaissance de texte d'iOS, et les envoie à l'app.
Rien à installer.

## Utilisation (15 secondes, le soir)

1. Dans Yazio, onglet **Journal**, en haut : le résumé avec *Mangées*, *Glucides*, *Protéines*, *Lipides*.
2. Prends une **capture d'écran** (bouton latéral + volume haut).
3. Lance le raccourci « Capture Yazio » (icône sur l'écran d'accueil ou Raccourcis). Une notification confirme,
   par exemple « Capture lue : 2310 kcal · P 140 g · G 270 g · L 80 g (06/12). »

La capture compte pour **aujourd'hui**. Refaire une capture le même jour remplace la valeur précédente.

## Créer le raccourci (3 min)

App **Raccourcis** → **+** → nomme-le « Capture Yazio ». Ajoute dans l'ordre :

1. **Rechercher des photos**
   - Filtre : *Album* · *est* · **Captures d'écran**
   - Trier par *Date de création*, *du plus récent au plus ancien* · **Limite : 1**
2. **Extraire le texte de l'image** (entrée : *Photos*)
3. **Obtenir le contenu de l'URL**
   - URL : `http://ton-mac.local:8000/api/nutrition/screenshot` (ou l'adresse `https://…ts.net/…` si tu as Tailscale)
   - Méthode : *POST* · Corps de la requête : *JSON*
   - Un champ **Texte** nommé `text` = *Texte extrait*
4. **Obtenir la valeur du dictionnaire** : clé `message` (dans *Contenu de l'URL*)
5. **Afficher la notification** : *Valeur du dictionnaire*

Si l'écran n'est pas reconnu, l'app répond « Je n'ai pas reconnu l'écran Yazio… » : refais la capture
avec le résumé bien visible (les chiffres *Mangées*, *Glucides*, *Protéines*, *Lipides* doivent être sur l'image).

## Vérifier

Onglet **Nutrition** de l'app : la journée apparaît. Les calories sont recoupées avec les macros :
si l'OCR se trompe de nombre, l'app garde celui qui correspond aux macros.
