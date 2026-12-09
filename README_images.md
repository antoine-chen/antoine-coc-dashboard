# Images du dashboard

Les chemins locaux du projet sont centralisés dans `src/data/assets.ts`.

## Images du jeu

Pour les icônes de troupes, sorts, héros, engins et bâtiments, le projet utilise automatiquement le CDN communautaire ClashKing Assets : `https://assets.clashk.ing`. Les chemins sont construits depuis le nom de l'élément dans `upgradeImage()` ; un fallback local dans `public/images/categories/` est utilisé si l'image n'est pas disponible.

Source et crédit à conserver dans le projet : https://github.com/ClashKingInc/ClashKingAssets

## Images locales optionnelles

Dépose les images personnalisées dans `public/images/` :

- `town-hall.svg`
- le visuel ouvrier est fourni par `helpers/builder-apprentice.svg`
- `categories/laboratory.svg`
- `categories/building.svg`, `categories/hero.svg`, `categories/troop.svg`, `categories/spell.svg`, `categories/siege.svg`, `categories/brigade.svg`, `categories/laboratory.svg`
- `boosts/builder-potion.svg`, `boosts/magic-snack.svg`, `boosts/research-potion.svg`
- `helpers/builder-apprentice.svg`, `helpers/lab-assistant.svg`

Les illustrations des boosts et des assistants sont fournies en SVG dans le projet. Les icônes de jeu des unités et bâtiments restent récupérées par le CDN.
