# Adresse sécurisée (https) avec Tailscale

Sans cela, Safari affiche « Cette connexion n'est pas sécurisée » et attend quelques secondes avant d'ouvrir l'app.
Avec Tailscale (gratuit pour un usage personnel), l'app a une adresse `https://…ts.net` : plus d'avertissement,
et tu peux aussi l'ouvrir **hors de chez toi**. Compte 10 minutes, une seule fois.

Rien n'est exposé sur Internet : seuls tes appareils connectés à ton compte Tailscale joignent l'app.

## Étape 1 — Installer Tailscale (Mac et iPhone)

1. Mac : `brew install --cask tailscale`, puis ouvre **Tailscale** (Cmd + Espace). Connecte-toi (compte Google, Apple ou autre).
   Autorise l'extension réseau si macOS le demande.
2. iPhone (et iPad) : installe **Tailscale** depuis l'App Store, ouvre-le, connecte-toi **avec le même compte**,
   accepte l'ajout de la configuration VPN.

✅ Vérifie : sur le Mac, l'icône Tailscale est dans la barre des menus, et ton iPhone apparaît dans la liste des appareils.

## Étape 2 — Activer le HTTPS (2 min)

1. Sur le Mac, ouvre https://login.tailscale.com/admin/dns dans le navigateur.
2. Vérifie que **MagicDNS** est activé.
3. Plus bas, dans **HTTPS Certificates**, touche **Enable HTTPS** et confirme.

## Étape 3 — Activer l'adresse sur le Mac

```bash
~/RoadToFeb27/run.sh https
```
Le Terminal affiche par exemple `✅ Adresse sécurisée : https://macbook-de-leo.tail1234.ts.net`. **Note-la.**
Le réglage survit aux redémarrages du Mac.

## Étape 4 — Ouvrir l'app sur l'iPhone

1. Vérifie que **Tailscale est activé** sur l'iPhone (interrupteur en haut de l'app Tailscale).
2. Dans Safari, ouvre l'adresse `https://…ts.net`.
3. **Partager › Sur l'écran d'accueil**. Supprime l'ancienne icône `http://`.

✅ Vérifie : pas d'avertissement, et dans **Bien démarrer** la ligne « App sur l'écran d'accueil » est cochée.
Même chose sur l'iPad.

## À savoir

- Tailscale doit rester **activé** sur l'iPhone pour ouvrir l'app. Il consomme très peu de batterie.
- Le **raccourci Yazio** et le **widget** peuvent garder l'adresse `http://….local:8000`, qui marche toujours chez toi
  sans Tailscale. Pour qu'ils marchent aussi dehors, remplace-la par l'adresse https.
- Revenir en arrière : `~/RoadToFeb27/run.sh https-off`.

## Si ça bloque

| Problème | Solution |
|---|---|
| `run.sh https` dit que Tailscale refuse | L'étape 2 n'est pas faite (HTTPS Certificates). |
| Page qui ne charge pas sur l'iPhone | Tailscale est-il activé sur l'iPhone ? Le Mac est-il réveillé ? |
| « Tailscale n'est pas connecté » | Ouvre l'app Tailscale sur le Mac et connecte-toi. |
