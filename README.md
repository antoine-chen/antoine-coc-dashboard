# COC Dashboard

Application React + TypeScript + Vite, avec stockage local IndexedDB.

## Développement

```bash
npm install
npm run dev
```

## API Supercell (profil joueur)

La clé Supercell ne doit jamais être placée dans le code React ni dans une variable `VITE_*`.

1. Crée une clé API depuis le portail développeur Clash of Clans.
2. Dans Vercel : Project → Settings → Environment Variables, ajoute `SUPERCELL_API_TOKEN` avec la clé.
3. Redéploie le projet.

Le endpoint serveur `api/player.ts` appelle l'API officielle et renvoie uniquement les données publiques du joueur. Supercell contrôle également l'adresse IP autorisée pour la clé : si Vercel renvoie une erreur 403, vérifie la liste d'IP autorisées dans le portail Supercell et la configuration réseau de l'hébergement.

Pour tester l'endpoint localement, utilise `vercel dev` après avoir installé la CLI Vercel et défini `SUPERCELL_API_TOKEN` dans ton environnement. `npm run dev` seul lance Vite et ne démarre pas le dossier `api/`.

## Images

Dépose les images dans `public/images/`. Les chemins sont centralisés dans `src/data/assets.ts`. Voir `public/images/README.md` pour les noms attendus.

## Données

Les comptes, ouvriers et améliorations sont stockés localement dans IndexedDB. L'export/import JSON reste disponible. Les données ne sont pas envoyées à un serveur, à l'exception du TAG envoyé au endpoint serveur pour demander le profil public Supercell.

## Données de progression Clash of Clans

Les durées, niveaux maximums et conditions d'hôtel de ville sont chargés depuis le dépôt public [GoblinsFarm/clash-of-clans-data](https://github.com/GoblinsFarm/clash-of-clans-data), qui retranscrit les fichiers du jeu. Les données sont utilisées via la fonction serveur `api/game-data.ts`, limitée à une liste blanche de fichiers statiques. Attribution : Goblins Farm, licence CC BY 4.0. Ces données communautaires ne sont pas affiliées à Supercell ; vérifie en jeu avant de lancer une amélioration.

Les niveaux du profil (troupes, sorts et héros) viennent de l'API Clash of Clans. Les niveaux de bâtiments ne sont pas fournis par cette API ; le dashboard continue de proposer l'import de l'export JSON du village pour les récupérer.
