# COC Dashboard

Application React + TypeScript + Vite, avec stockage local IndexedDB.

## Développement local

Le serveur Vite démarre aussi les routes du dossier `api/` grâce au middleware défini dans `vite.config.ts`.

```bash
npm install
cp .env.example .env.local
# Renseigner SUPERCELL_API_TOKEN dans .env.local si tu veux synchroniser les profils
npm run dev
```

Ouvre l'adresse affichée par Vite, généralement `http://localhost:5173`.

**Configuration détaillée :** consulte [`README_LOCAL.md`](./README_LOCAL.md) pour les commandes Windows/macOS/Linux, la configuration de la clé, les tests de compilation et le dépannage.

## Clé API Supercell et sécurité

La clé doit rester côté serveur. Ne la place jamais dans un fichier React/TypeScript, dans le dépôt Git, ni dans une variable `VITE_*`.

- **En local :** utilise uniquement `SUPERCELL_API_TOKEN` dans `.env.local`.
- **Sur Vercel :** configure `SUPERCELL_API_TOKEN` dans Project → Settings → Environment Variables, puis redéploie.
- Le fichier `.gitignore` ignore `.env.local` et les autres fichiers `.env.*`, tout en autorisant `.env.example` qui ne contient aucun secret.

Les routes serveur `api/player.ts` et `api/clan-activity.ts` lisent la clé via `process.env.SUPERCELL_API_TOKEN`. Le navigateur appelle les routes `/api/...` et ne reçoit jamais la clé.

Supercell contrôle également l'adresse IP autorisée pour la clé. En cas d'erreur 403, vérifie les IP autorisées dans le portail développeur Supercell et la configuration réseau de l'hébergement.

## Images

Dépose les images dans `public/images/`. Les chemins sont centralisés dans `src/data/assets.ts`. Voir `README_images.md` pour les noms attendus et les règles de remplacement.

## Données

Les comptes, ouvriers et améliorations sont stockés localement dans IndexedDB. Les données ne sont pas envoyées à un serveur, à l'exception des tags de joueurs/clans nécessaires aux routes API pour récupérer les données publiques demandées.

## Données de progression Clash of Clans

Les durées, niveaux maximums et conditions d'hôtel de ville sont chargés depuis le dépôt public [GoblinsFarm/clash-of-clans-data](https://github.com/GoblinsFarm/clash-of-clans-data), qui retranscrit les fichiers du jeu. Les données sont utilisées via la fonction serveur `api/game-data.ts`, limitée à une liste blanche de fichiers statiques. Attribution : Goblins Farm, licence CC BY 4.0. Ces données communautaires ne sont pas affiliées à Supercell ; vérifie en jeu avant de lancer une amélioration.

Les niveaux du profil (troupes, sorts et héros) viennent de l'API Clash of Clans. Les niveaux de bâtiments ne sont pas fournis par cette API ; le dashboard continue de proposer l'import de l'export JSON du village pour les récupérer.

## Licence

Copyright © 2026 Antoine. Tous droits réservés. Le code source est propriétaire : toute copie, modification ou diffusion nécessite l'accord écrit de l'auteur (voir `LICENSE`).

## Mentions légales

Ce contenu n'est pas affilié à, approuvé, sponsorisé ou spécifiquement validé par Supercell, et Supercell n'est pas responsable de celui-ci. Pour plus d'informations, consulte la politique de contenu des fans de Supercell : https://supercell.com/en/fan-content-policy/

Clash of Clans est une marque de Supercell. Les images viennent de ClashKing Assets. Les données de progression viennent de GoblinsFarm/clash-of-clans-data (Goblins Farm, licence CC BY 4.0).
