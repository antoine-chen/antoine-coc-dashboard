# COC Dashboard

Prototype web mobile-first pour gérer plusieurs comptes Clash of Clans, les ouvriers et le laboratoire.

## Prérequis
- Node.js 20.19+ (ou version LTS récente)
- npm
- Un compte GitHub

## Lancer en local
```bash
npm install
npm run dev
```
Ouvre l'adresse affichée par Vite (généralement http://localhost:5173).

## Vérifier la compilation
```bash
npm run build
npm run preview
```

## Publier sur GitHub puis tester sur le web
1. Décompresse `coc-dashboard.zip`.
2. Crée un dépôt GitHub vide nommé `coc-dashboard`.
3. Dans le dossier décompressé, ouvre un terminal.
4. Exécute :
```bash
git init
git add .
git commit -m "Initial COC Dashboard"
git branch -M main
git remote add origin https://github.com/TON-PSEUDO/coc-dashboard.git
git push -u origin main
```
5. Sur Vercel, connecte ton compte GitHub, clique **Add New → Project**, puis importe `coc-dashboard`.
6. Laisse les réglages Vite par défaut :
   - Build command : `npm run build`
   - Output directory : `dist`
7. Clique **Deploy**. Vercel fournira une URL publique.

## Installer sur Android
1. Ouvre l'URL Vercel dans Chrome sur ton téléphone.
2. Menu ⋮ → **Installer l'application** ou **Ajouter à l'écran d'accueil**.
3. Lance-la depuis la nouvelle icône.

## Images
Toutes les références d'images sont centralisées dans `src/data/assets.ts`.
Dépose tes images dans `src/assets/images/` et utilise des chemins importés (ou dans `public/images/` pour les chemins `/images/...` de la configuration). Pour le moment, les images du jeu ne sont pas incluses : ajoute tes fichiers PNG transparents dans `public/images/` en gardant les noms listés dans `assets.ts`.

## Structure
```text
src/
  assets/images/       # tes fichiers images sources
  components/          # composants réutilisables
  data/                # catalogue, valeurs par défaut, chemins d'images
  hooks/               # hooks React
  pages/               # pages de l'application
  services/            # stockage, API Supercell, notifications
  types/               # types TypeScript
  utils/               # fonctions utilitaires
  App.tsx
  main.tsx
```

## État du prototype / limites connues
- Les comptes, profils, timers et améliorations sont sauvegardés localement dans IndexedDB.
- Le nombre d'ouvriers se règle dans le profil de chaque compte, de 2 à 6.
- Le laboratoire accepte toutes les catégories, y compris les brigades. Si une durée automatique fiable n'est pas connue, la durée est saisie manuellement.
- Les durées de laboratoire sont actuellement manuelles : aucune durée n'est inventée.
- La connexion réelle à l'API Supercell n'est pas activée. Une clé Supercell ne doit jamais être exposée dans le navigateur ; il faudra un backend/proxy sécurisé.
- Les notifications navigateur sont un premier niveau de test. Le navigateur doit avoir l'autorisation et, selon Android, peut suspendre les rappels quand l'application est fermée. Les rappels fiables en arrière-plan nécessitent une stratégie dédiée.
- Les rappels automatiques 15 min avant / à la fin / toutes les 15 min ne sont pas encore un ordonnanceur persistant final : tester sur appareil et compléter avant usage réel.

Ce ZIP est une première base de test, pas une version finale intégrant déjà toutes les fonctions du cahier des charges.
