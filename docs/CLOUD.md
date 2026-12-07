# RoadToFeb27 sur un serveur (Oracle Cloud, gratuit)

But : l'app tourne jour et nuit, **même Mac fermé**, avec une adresse publique `https://roadtofeb27.….ts.net`
qui marche sur l'iPhone partout, **sans Tailscale activé sur l'iPhone**.

Compte 45 minutes, une seule fois. Les étapes 1 et 2 se font dans le navigateur, le reste dans le Terminal du Mac.

## Ce qui change

| | Avant (Mac) | Après (serveur) |
|---|---|---|
| Mac fermé | app injoignable | l'app tourne |
| Adresse | `https://mac….ts.net` (Tailscale sur l'iPhone) | `https://roadtofeb27.….ts.net`, ouverte à Internet |
| Code d'accès | facultatif | **obligatoire**, 6 chiffres ou plus. Après 5 erreurs, la connexion se bloque 1 min, puis 2, 4… jusqu'à 1 h |
| Garmin, Yazio (capture), notifications, Claude | ✓ | ✓ (identique) |
| Import Liftosaur | dossier iCloud surveillé | **« Coller une séance »** ou le fichier (le serveur ne voit pas iCloud) |
| Sauvegarde | iCloud Drive chaque jour | sur le serveur chaque jour + **un mail par semaine** avec la base en pièce jointe |
| Mises à jour | automatiques | automatiques (plus besoin de commande) |

Sécurité : seul le port https de Tailscale est ouvert au public. L'app n'écoute que sur la machine elle-même
(127.0.0.1) ; la documentation technique de l'API est masquée ; sans code défini, le serveur reste fermé.

## Étape 1 — Créer le compte Oracle (15 min)

1. Va sur https://signup.cloud.oracle.com et crée un compte **Free Tier**.
2. **Région d'accueil** : choisis *France Central (Paris)* ou *France South (Marseille)*. Elle ne se change plus ensuite.
3. Oracle demande une **carte bancaire** pour vérifier ton identité : rien n'est prélevé tant que tu restes sur
   les ressources marquées *Always Free*.

## Étape 2 — Créer le serveur (10 min)

1. Dans la console Oracle : menu ☰ › **Compute** › **Instances** › **Create instance**.
2. **Name** : `roadtofeb27`.
3. **Image** : *Change image* › **Ubuntu** › **Canonical Ubuntu 24.04** (pas 22.04).
4. **Shape** : *Change shape* › **Ampere** › `VM.Standard.A1.Flex` avec **1 OCPU et 6 GB**. Badge *Always Free eligible*.
   - Si Oracle répond *Out of capacity* : réessaie plus tard, ou prends `VM.Standard.E2.1.Micro` (AMD, aussi gratuit ;
     plus petit, le script ajoute de la mémoire d'appoint).
5. **Networking** : laisse les choix par défaut (*Assign a public IPv4 address* coché).
6. **Add SSH keys** : *Generate a key pair for me* › **Save private key** (le fichier arrive dans Téléchargements).
7. **Create**. Attends que l'état passe à *Running* (≈ 1 min) et **note l'adresse « Public IP address »**.

## Étape 3 — Se connecter au serveur depuis le Mac

Dans le Terminal (remplace le nom du fichier et l'adresse) :
```bash
chmod 600 ~/Downloads/ssh-key-*.key
```
```bash
ssh -i ~/Downloads/ssh-key-2026-12-07.key ubuntu@IP_PUBLIQUE
```
Réponds `yes` à la première question. L'invite devient `ubuntu@roadtofeb27:~$` : tu es sur le serveur.

## Étape 4 — Installer l'app sur le serveur (10 min)

Toujours connecté au serveur :
```bash
curl -fsSL https://raw.githubusercontent.com/leopolddessard35-a11y/rodtofeb27/main/deploy/server-setup.sh | bash
```
Le script installe tout, puis te demande :
1. **Un code d'accès** de 6 à 8 chiffres (deux fois). C'est lui que tu saisiras sur l'iPhone.
2. **Un lien Tailscale** : ouvre-le sur le Mac et connecte-toi avec **le même compte** que d'habitude.
   Le serveur apparaît sous le nom `roadtofeb27`.

## Étape 5 — Ouvrir l'adresse publique

À la fin, Tailscale peut afficher un lien du type `https://login.tailscale.com/f/funnel?node=…` :
ouvre-le et accepte **Enable Funnel** (et *Enable HTTPS* s'il le demande). Le script continue tout seul.

Le Terminal affiche : `✅ Adresse publique : https://roadtofeb27.tail1234.ts.net`. **Note-la.**
Si tu as fermé le Terminal avant : reconnecte-toi (étape 3) et lance `~/RoadToFeb27/run.sh funnel`.

## Étape 6 — Copier tes données du Mac vers le serveur

Tape `exit` pour revenir sur le Mac, mets l'app du Mac à jour puis lance la copie :
```bash
git -C ~/RoadToFeb27 pull --ff-only
```
```bash
~/RoadToFeb27/run.sh cloud-push ubuntu@roadtofeb27
```
La copie envoie la base complète (séances, nutrition, pesées, réglages, notifications) et la connexion Garmin.
Si macOS demande une connexion Tailscale dans le navigateur, accepte (c'est le SSH de Tailscale).
À la question finale, réponds **o** : le Mac arrête son app, et il n'y a plus qu'une seule copie vivante, sur le serveur.

## Étape 7 — L'iPhone

1. Dans Safari, ouvre `https://roadtofeb27.….ts.net` (Tailscale peut rester **éteint** sur l'iPhone).
2. Saisis le code d'accès.
3. **Partager › Sur l'écran d'accueil**. Supprime l'ancienne icône.
4. Widget et rappel pesée : **Réglages › Guides** dans la nouvelle app, recopie l'adresse et le script (nouvelle clé).

✅ Vérifie dans **Réglages** : Garmin *Connecté* (sinon, reconnecte-le depuis la tuile Garmin), Notifications actives,
et dans **Notifications** l'interrupteur **Sauvegarde par mail** (Gmail).

## Au quotidien

- Après la séance : Liftosaur › Partager › **Copier en texte**, puis dans l'app **Entraînement › Importer**.
- Rien à mettre à jour : le serveur récupère les nouvelles versions tout seul et redémarre.
- Le Mac peut rester fermé.

## Commandes utiles (sur le serveur : `ssh ubuntu@roadtofeb27`)

| Besoin | Commande |
|---|---|
| L'app répond-elle ? | `~/RoadToFeb27/run.sh status` |
| Code oublié / le changer | `~/RoadToFeb27/run.sh set-code` |
| Revoir l'adresse publique | `~/RoadToFeb27/run.sh funnel` |
| Redémarrer l'app | `sudo systemctl restart roadtofeb27` |

## Restaurer une sauvegarde

1. Récupère le fichier `roadtofeb27-AAAA-MM-JJ.sqlite.gz` du mail « Sauvegarde de la semaine » sur le Mac.
2. Dans le Terminal du Mac :
```bash
gunzip ~/Downloads/roadtofeb27-*.sqlite.gz
```
```bash
ssh ubuntu@roadtofeb27 'sudo systemctl stop roadtofeb27 && rm -f ~/RoadToFeb27/data/roadtofeb27.sqlite-*'
```
```bash
scp ~/Downloads/roadtofeb27-*.sqlite ubuntu@roadtofeb27:RoadToFeb27/data/roadtofeb27.sqlite
```
```bash
ssh ubuntu@roadtofeb27 'sudo systemctl start roadtofeb27'
```
Les copies quotidiennes sont aussi sur le serveur, dans `~/RoadToFeb27/data/backups` (14 jours).

## À savoir sur Oracle

- Oracle peut **récupérer une machine Always Free jugée inactive** (processeur presque toujours au repos pendant 7 jours).
  Si cela arrivait, tu recevrais un mail d'Oracle avant ; tes données sont dans les mails de sauvegarde.
  Pour l'éviter complètement : passe le compte en *Pay As You Go* (Billing › Upgrade). Ça reste gratuit tant que tu
  n'utilises que des ressources *Always Free* ; ajoute alors une alerte de budget à 1 € (Billing › Budgets).
- Une fois l'étape 6 réussie, tu peux fermer le port SSH public : console Oracle › Networking › Virtual Cloud Networks ›
  ton réseau › Security Lists › Default › supprime la règle d'entrée *port 22*. Tu passes alors uniquement par
  `ssh ubuntu@roadtofeb27` (Tailscale).

## Si ça bloque

| Problème | Solution |
|---|---|
| *Out of capacity* à l'étape 2 | Réessaie à une autre heure, ou prends `VM.Standard.E2.1.Micro`. |
| `Permission denied (publickey)` à l'étape 3 | Vérifie le nom du fichier `.key` et le `chmod 600`. |
| `Python 3.11+ requis` | Le serveur est en Ubuntu 22.04 : recrée-le en 24.04. |
| `ssh ubuntu@roadtofeb27` ne trouve pas le serveur | Tailscale doit être allumé sur le Mac. |
| « Aucun code n'est encore défini sur le serveur » | `~/RoadToFeb27/run.sh set-code` sur le serveur. |
| « Trop d'essais » | Attends la durée indiquée : l'app bloque les essais au hasard. |
