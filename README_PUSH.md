# Configuration des notifications Push

Les données du village, les comptes, les améliorations et les timers restent dans IndexedDB sur l'appareil. Le serveur ne reçoit que les abonnements Push des appareils et les informations minimales nécessaires à la planification (identifiant/nom du compte, identifiant/nom de l'amélioration, échéance et réglages de notification).

## 1. Installer les dépendances

À la racine du projet :

```bash
npm install
npx web-push generate-vapid-keys
```

La commande affiche une clé publique et une clé privée. Garde la clé privée secrète.

## 2. Créer le stockage technique

Crée une base Redis dans Upstash et récupère son URL REST et son token REST. Elle sert uniquement à conserver les abonnements Push et les notifications programmées ; elle ne contient pas les données complètes du village.

## 3. Variables d'environnement Vercel

Ajoute ces variables dans Vercel > Project > Settings > Environment Variables :

| Variable | Valeur |
|---|---|
| `VAPID_PUBLIC_KEY` | Clé publique générée à l'étape 1 |
| `VAPID_PRIVATE_KEY` | Clé privée générée à l'étape 1 |
| `VAPID_SUBJECT` | `mailto:ton-email@example.com` |
| `VITE_VAPID_PUBLIC_KEY` | La même clé publique VAPID |
| `UPSTASH_REDIS_REST_URL` | URL REST Upstash |
| `UPSTASH_REDIS_REST_TOKEN` | Token REST Upstash |
| `PUSH_SYNC_TOKEN` | Secret aléatoire partagé avec tes appareils |
| `CRON_SECRET` | Autre secret aléatoire, réservé au déclencheur Cron |

Génère les deux secrets avec deux commandes séparées :

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Ne mets jamais `VAPID_PRIVATE_KEY`, `UPSTASH_REDIS_REST_TOKEN`, `PUSH_SYNC_TOKEN` ou `CRON_SECRET` dans une variable `VITE_` ou dans le code source.

## 4. Installer / mettre à jour le lockfile

Après avoir récupéré les fichiers, exécute :

```bash
npm install
npm run build
```

`npm install` met à jour `package-lock.json`. Committe aussi ce fichier avant de déployer, car Vercel utilise `npm ci`.

## 5. Déclencher le planificateur toutes les minutes

**Important pour Vercel Hobby (gratuit) :** les Cron Jobs Vercel ne peuvent pas être exécutés toutes les minutes sur ce plan. Pour garder les relances toutes les 5 minutes, utilise un planificateur externe gratuit comme cron-job.org :

- URL : `https://TON-DOMAINE.vercel.app/api/push-cron`
- Méthode : `GET`
- Fréquence : toutes les minutes
- En-tête HTTP : `Authorization: Bearer TON_CRON_SECRET`

Le endpoint refuse les appels sans ce secret. Si ton projet Vercel est sur Pro, tu peux plutôt ajouter un Cron Vercel chaque minute dans `vercel.json` avec `"crons": [{"path":"/api/push-cron","schedule":"* * * * *"}]`.

## 6. Activer les appareils

1. Déploie le projet sur Vercel et ouvre le site en HTTPS.
2. Ouvre le bouton Notifications dans le dashboard.
3. Autorise les notifications du navigateur.
4. Au premier enregistrement de chaque appareil, colle le `PUSH_SYNC_TOKEN` demandé dans la fenêtre. Il est conservé localement sur cet appareil.
5. Dans les paramètres de chaque compte, active les notifications et règle les options souhaitées.

Sur iPhone/iPad, ajoute d'abord la PWA à l'écran d'accueil, puis ouvre-la depuis cette icône pour autoriser les notifications Web Push. L'appareil doit être allumé, connecté à Internet et ne pas bloquer les notifications du site.

## 7. Fonctionnement

Le navigateur envoie au serveur les échéances et les réglages des comptes activés. Le planificateur interroge le serveur chaque minute et envoie les notifications dues. Valider/retirer une amélioration dans le dashboard la retire de la prochaine synchronisation ; ses rappels futurs sont alors supprimés. Les réglages sont indépendants pour chaque compte.

Le serveur envoie les notifications à tous les appareils enregistrés. Les appareils peuvent être retirés individuellement dans les réglages de notification du navigateur/système. Désactiver les notifications d'un compte dans le dashboard supprime ses rappels, mais conserve les abonnements des appareils pour les autres comptes.

## Limites

- Un appareil éteint ne peut pas afficher une notification pendant qu'il est éteint. Le service Push peut la remettre après rallumage, selon le système et la validité de la notification.
- Le navigateur / système peut retarder ou limiter la livraison ; Web Push n'est pas une garantie de livraison à la seconde exacte.
- Les échéances ne sont synchronisées que depuis l'appareil où les données locales existent. Si tu réimportes/recrées un compte sur un autre appareil, ses timers doivent aussi y être configurés pour alimenter le serveur.
- Il n'y a pas de connexion utilisateur dans ce projet : protège `PUSH_SYNC_TOKEN` et `CRON_SECRET`. Toute personne disposant du jeton Push pourrait enregistrer un appareil sur ton installation.
