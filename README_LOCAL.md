# COC Dashboard — installation et test en local

Ce guide explique comment installer le projet, configurer l'API Supercell et lancer le dashboard sur ton ordinateur.

## 1. Prérequis

- Installer **Node.js 20 LTS** (npm est installé avec Node.js).
- Ouvrir un terminal dans le dossier du projet, à la racine — le dossier qui contient `package.json`.

Pour vérifier que Node.js et npm sont installés :

```bash
node -v
npm -v
```

## 2. Installer les dépendances

À faire la première fois, ou après une modification des dépendances :

```bash
npm install
```

## 3. Configurer la clé API Supercell (facultatif, mais nécessaire pour synchroniser les profils)

**La clé API ne doit jamais être écrite dans le code source**, ni dans un fichier React/TypeScript, ni dans une variable préfixée par `VITE_`.

1. À la racine du projet, copie le fichier `.env.example` et nomme la copie `.env.local`.
2. Ouvre `.env.local` avec ton éditeur de texte.
3. Remplace la ligne vide par ta vraie clé :

```env
SUPERCELL_API_TOKEN=COLLE_TA_CLE_API_ICI
```

Tu peux créer le fichier et l'ouvrir directement depuis le terminal :

**Windows (PowerShell) :**

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

**macOS / Linux :**

```bash
cp ...env.example .env.local
nano .env.local
```

Le fichier `.env.local` est ignoré par Git grâce au `.gitignore` : ta clé ne doit donc pas être envoyée sur GitHub. Ne partage jamais ce fichier et ne colle pas ta clé dans un message ou une capture d'écran.

Le serveur Vite lit cette variable côté serveur. Elle n'est pas intégrée au JavaScript envoyé au navigateur.

> Si tu n'as pas encore de clé API, tu peux quand même lancer l'application et tester l'interface ainsi que les données et minuteries déjà enregistrées dans ton navigateur. L'ajout ou la synchronisation d'un profil via Supercell ne fonctionnera pas et indiquera que l'API n'est pas configurée.

## 4. Lancer l'application en local

Dans le terminal, à la racine du projet :

```bash
npm run dev
```

Vite affiche une adresse locale, généralement :

```text
http://localhost:5173
```

Ouvre cette adresse dans ton navigateur. Laisse le terminal ouvert pendant que tu utilises l'application. Pour arrêter le serveur, fais `Ctrl + C` dans le terminal.

## 5. Tester les routes API en local

Le projet contient des fonctions API prévues pour Vercel dans le dossier `api/`. Le serveur de développement Vite les rend également accessibles en local grâce au middleware ajouté dans `vite.config.ts`.

Les routes prises en charge sont :

- `/api/player`
- `/api/game-data`
- `/api/clan-activity`
- `/api/player-war-stats`

Tu n'as pas besoin de lancer un deuxième serveur ni de modifier les URL dans l'application.

Si tu modifies `.env.local` pendant que le serveur tourne, arrête puis relance `npm run dev` pour recharger la configuration.

## 6. Vérifier la compilation de production

Pour vérifier que TypeScript et Vite compilent le projet :

```bash
npm run build
```

Pour prévisualiser localement la version compilée :

```bash
npm run preview
```

Vite affiche alors l'adresse à ouvrir, généralement `http://localhost:4173`.

## Dépannage rapide

- **`npm` ou `node` n'est pas reconnu** : installe Node.js 20 LTS, ferme puis rouvre le terminal, et vérifie avec `node -v` et `npm -v`.
- **La page ne s'ouvre pas** : vérifie que `npm run dev` tourne toujours et ouvre exactement l'adresse affichée dans le terminal.
- **« API Supercell non configurée »** : vérifie que `.env.local` est bien à la racine, que le nom de variable est exactement `SUPERCELL_API_TOKEN`, puis redémarre Vite.
- **Erreur lors de l'appel à Supercell** : vérifie que la clé est valide et autorisée pour l'API Clash of Clans.
- **Port 5173 déjà utilisé** : Vite peut proposer automatiquement un autre port. Utilise l'adresse affichée dans le terminal.
- **Après avoir remplacé des fichiers** : relance `npm run dev`. Si les dépendances ont changé, relance aussi `npm install`.

## Commandes utiles — récapitulatif

```bash
# Installer les dépendances
npm install

# Démarrer le serveur local
npm run dev

# Vérifier la compilation
npm run build

# Prévisualiser la version compilée
npm run preview
```
