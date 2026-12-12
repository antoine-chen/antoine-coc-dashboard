# Configuration des notifications Push

Les données du village, les comptes, les améliorations et les timers restent dans IndexedDB sur chaque appareil. Le serveur conserve uniquement l'abonnement Push et les informations minimales nécessaires à la planification des notifications.

## 1. Variables d'environnement Vercel

Dans Vercel > Project > Settings > Environment Variables :

| Variable | Utilisation |
|---|---|
| `VAPID_PUBLIC_KEY` | Clé publique VAPID côté serveur |
| `VAPID_PRIVATE_KEY` | Clé privée VAPID, secrète et côté serveur uniquement |
| `VAPID_SUBJECT` | Exemple : `mailto:ton-email@example.com` |
| `VITE_VAPID_PUBLIC_KEY` | Copie publique de la clé VAPID utilisée par le navigateur |
| `UPSTASH_REDIS_REST_URL` | URL REST de la base Upstash |
| `UPSTASH_REDIS_REST_TOKEN` | Token privé REST Upstash |
| `CRON_SECRET` | Secret utilisé uniquement par cron-job.org pour appeler le cron |

Ne mets jamais `VAPID_PRIVATE_KEY`, `UPSTASH_REDIS_REST_TOKEN` ou `CRON_SECRET` dans une variable `VITE_` ou dans le code source.

**Il n'y a plus de `PUSH_SYNC_TOKEN`** : l'utilisateur active les notifications via l'autorisation du navigateur. L'API vérifie l'origine, valide les données, limite la fréquence des synchronisations et isole les échéances par installation.

## 2. Générer les clés VAPID (si elles ne sont pas déjà créées)

```bash
npx web-push generate-vapid-keys
```

Conserve la clé privée secrète. `VAPID_PUBLIC_KEY` et `VITE_VAPID_PUBLIC_KEY` doivent contenir la même clé publique.

## 3. Planificateur

Garde cron-job.org :

- URL : `https://TON-DOMAINE.vercel.app/api/push-cron`
- Méthode : `GET`
- Fréquence : toutes les minutes
- En-tête HTTP : `Authorization: Bearer TON_CRON_SECRET`

Le endpoint cron refuse les appels sans ce secret.

## 4. Activer les notifications

1. Déploie le projet sur Vercel et ouvre le site en HTTPS.
2. Ouvre Notifications dans le dashboard.
3. Clique sur **Autoriser les notifications**, puis accepte la demande du navigateur.
4. Active les notifications dans les paramètres de chaque compte.

Aucun compte, mot de passe ou token à copier n'est demandé. Chaque navigateur/profil possède un identifiant d'installation aléatoire différent. Les notifications ne sont envoyées qu'à l'abonnement Push enregistré pour cette installation.

Sur iPhone/iPad, ajoute d'abord la PWA à l'écran d'accueil, puis ouvre-la depuis cette icône pour autoriser les notifications Web Push. L'appareil doit être allumé et connecté à Internet.

## 5. Fonctionnement et limites

Le navigateur envoie au serveur les échéances des comptes locaux activés. Le cron vérifie les échéances chaque minute. Les rappels futurs sont recalculés à chaque synchronisation ; valider ou retirer une amélioration les supprime de la prochaine synchronisation.

Les données restent locales : les timers doivent être configurés séparément sur chaque appareil. Les appareils d'un même utilisateur ne sont pas automatiquement regroupés ; chaque installation reçoit uniquement les notifications dont elle a synchronisé les échéances.

La séparation par identifiant d'installation évite les mélanges accidentels, mais ce n'est pas une authentification forte : une API publique sans compte ne peut pas garantir qu'un identifiant ne sera jamais usurpé. L'origine, la validation des données et la limitation de débit réduisent les abus sans demander de mot de passe.

Web Push n'est pas une garantie de livraison à la seconde exacte : le navigateur ou le système peut retarder une notification. Un appareil éteint ne peut pas afficher une notification pendant qu'il est éteint.
