# Raccourci iOS « Envoyer Yazio »

Yazio écrit tes calories et tes macros dans **Apple Santé**. Ce raccourci lit les 14 derniers
jours dans Santé et les envoie à l'app sur ton Mac. Comme il renvoie toujours 14 jours, un envoi
raté (Mac éteint, autre Wi-Fi) est rattrapé automatiquement au suivant.

## 0. Prérequis (une fois)

- Yazio → Profil → Réglages → **Apple Santé** → autoriser l'écriture de l'énergie et des nutriments.
- Note l'adresse affichée dans l'app : **Réglages → Yazio (Raccourci iOS) → Copier**.
  Elle ressemble à `http://ton-mac.local:8000/api/nutrition/health`.

## 1. Créer le raccourci (≈ 5 min)

App **Raccourcis** → **+** → nomme-le « Envoyer Yazio ». Ajoute dans l'ordre :

**Bloc calories**

1. **Rechercher des échantillons Santé**
   - Type : *Énergie alimentaire*
   - Filtre : *Date de début* · *est dans les derniers* · *14 jours*
   - Grouper par : *Jour* · Unité : *kcal*
2. **Répéter avec chaque élément** (de *Échantillons Santé*). À l'intérieur :
   1. **Formater la date** : *Date de début* de *Élément répété*, format *Personnalisé* `yyyy-MM-dd`
   2. **Texte** : `Date formatée;Valeur` (la variable *Date formatée*, un point-virgule, puis
      *Valeur* de *Élément répété*)
3. **Combiner le texte** : *Résultats de Répéter*, séparateur *Nouvelle ligne*
4. **Obtenir le contenu de l'URL**
   - URL : ton adresse `…/api/nutrition/health`
   - Méthode : *POST* · Corps de la requête : *JSON*
   - Ajoute un champ **Texte** nommé `kcal` = *Texte combiné*

**Bloc protéines** : duplique ces 4 actions avec le type *Protéines* (unité *g*) et le champ
JSON nommé `protein_g`. (Optionnel : *Glucides* → `carbs_g`, *Lipides* → `fat_g`.)

## 2. L'automatiser

Raccourcis → **Automatisation** → **+** → *Heure de la journée* → **22:00**, chaque jour →
*Exécuter immédiatement* → action **Exécuter le raccourci** « Envoyer Yazio ».

## Vérifier

Lance le raccourci à la main, puis ouvre l'onglet **Nutrition** : les jours apparaissent.

## Format accepté (pour info)

```
POST /api/nutrition/health
{"kcal": "2026-12-05;2850\n2026-12-06;2700", "protein_g": "2026-12-05;140"}
```
Une ligne `AAAA-MM-JJ;valeur` par jour. Espaces, virgules décimales et unités (« 2 850,5 kcal »)
sont tolérés. Un jour à 0 est ignoré (= « pas loggé », pas un jeûne). Chaque champ ne met à jour
que sa colonne : calories et protéines peuvent arriver séparément.

Test depuis le Mac :
```bash
curl -X POST http://localhost:8000/api/nutrition/health -H 'Content-Type: application/json' -d '{"kcal":"2026-12-06;2800"}'
```
