# Référence des images et des noms du jeu

Ce document est la règle de référence pour toute modification du catalogue, des images ou des niveaux d'amélioration. **À lire avant de modifier `catalog.ts`, `assets.ts` ou `UpgradeForm.tsx`.**

L'objectif est d'éviter les erreurs déjà rencontrées : image absente alors qu'un autre identifiant existe, niveau API non reconnu à cause d'un nom différent, confusion entre traduction française et nom anglais officiel.

## 1. Fichiers responsables

| Fichier | Responsabilité | À ne pas y faire |
|---|---|---|
| `src/data/catalog.ts` | Liste des éléments visibles et leur catégorie (`building`, `hero`, `troop`, `spell`, `siege`, `brigade`). | Ne pas y mettre des URL d'images ni des niveaux inventés. |
| `src/data/assets.ts` | Traduction du nom affiché vers l'identifiant d'image ClashKing et génération des URL candidates. | Ne pas utiliser le libellé français comme chemin CDN sans vérification. |
| `src/components/UpgradeForm.tsx` | Correspondance entre les noms du catalogue, les noms renvoyés par l'API joueur et les noms du fichier de données de progression. | Ne pas mélanger les correspondances d'images avec celles des niveaux. |
| `src/services/gameData.ts` | Chargement des données de niveaux/durées et recherche d'un élément dans ces données. | Ne pas déduire un niveau joueur à partir de l'image ou du catalogue. |

Une modification peut nécessiter plusieurs fichiers : corriger uniquement l'image ne corrige pas automatiquement le niveau, et inversement.

## 2. Règle fondamentale : trois noms différents

Pour chaque élément, distinguer systématiquement :

1. **Nom affiché** : traduction française utilisée dans l'interface et `UPGRADE_CATALOG`.
2. **Nom API joueur** : nom anglais exact susceptible d'être renvoyé dans `playerLevels` par l'API Supercell.
3. **Identifiant d'image** : nom/slug utilisé dans les chemins du CDN ClashKing Assets.

Ces trois valeurs peuvent être différentes. Il faut créer et vérifier les correspondances nécessaires dans leurs fichiers respectifs.

Exemple de principe (ne pas généraliser les valeurs à d'autres éléments) :

| Rôle | Exemple |
|---|---|
| Nom affiché | `Floraison` |
| Nom canonique des données du jeu | `Overgrowth Spell` |
| Identifiant d'image | À confirmer dans ClashKing Assets avant de l'ajouter |

**Important :** `Floraison` et `Surcroissance` ne doivent pas être ajoutés comme deux améliorations distinctes si elles désignent le même sort. Garder un seul libellé dans le catalogue et faire pointer les éventuels anciens noms/alias vers le même élément canonique.

## 3. Source des images

Les images des éléments du jeu viennent du CDN communautaire ClashKing Assets :

- Dépôt de référence : <https://github.com/ClashKingInc/ClashKingAssets>
- CDN : <https://assets.clashk.ing>

Avant d'ajouter ou de modifier un chemin :

1. Consulter le dépôt ClashKing Assets et identifier le vrai nom du fichier/dossier pour l'élément.
2. Vérifier la casse, les tirets, les underscores et le suffixe du fichier. Ne pas supposer que le slug français ou anglais évident est le bon.
3. Vérifier que l'URL candidate renvoie réellement une image (HTTP 200 et contenu image), et pas une page 404 ou une redirection vers une erreur.
4. Si plusieurs conventions existent dans le dépôt, ajouter les variantes vérifiées dans `upgradeImageCandidates()` dans l'ordre de préférence.
5. Tester l'image dans le menu de sélection et sur une amélioration déjà enregistrée.

Ne jamais déclarer une URL « corrigée » simplement parce qu'elle semble plausible. Une URL non vérifiée n'est qu'une hypothèse.

### Catégories et familles de chemins

Les chemins actuellement construits dans `src/data/assets.ts` suivent ces familles générales :

| Catégorie | Famille de chemins utilisée par le code |
|---|---|
| Sort | `/spells/...` |
| Héros | `/heroes/...` |
| Troupes | `/troops/...` |
| Engins de siège | `/troops/...` (selon les données ClashKing disponibles) |
| Brigades | `/squads/...`, avec replis éventuels vers des icônes de troupes représentatives |
| Bâtiments/défenses | `/buildings/home-village/...` puis autres variantes bâtiments |
| Pièges | `/traps/...` puis replis vérifiés vers `/buildings/...` |

Ces familles indiquent la logique actuelle du code, pas une garantie que chaque élément existe à chaque emplacement. Vérifier le dépôt pour chaque nouvel élément.

## 4. Correspondance des images (`src/data/assets.ts`)

- La fonction `slug()` normalise les accents et caractères spéciaux, puis consulte `aliases`.
- Ajouter un alias lorsque le nom français ne peut pas produire directement l'identifiant attendu.
- Ajouter une entrée dédiée dans `specialSlugs` lorsqu'un élément a plusieurs conventions de nommage possibles (par exemple tiret contre underscore).
- Ajouter les variantes dans `upgradeImageCandidates()` dans un ordre logique : chemin canonique vérifié d'abord, replis vérifiés ensuite.
- Garder les URL centralisées dans ce fichier. Ne pas disperser des URL ClashKing dans les composants.
- Ne pas ajouter de faux fichier local ou de SVG de remplacement pour masquer une URL cassée.

### Règle de fallback

**Si aucune image distante vérifiée n'existe, l'interface affiche `?`.** C'est le comportement voulu.

- Ne pas créer de SVG improvisé.
- Ne pas réutiliser l'image d'une autre troupe/sort/bâtiment uniquement pour éviter le `?`.
- Une icône représentative n'est autorisée que si le cas est explicitement prévu et pertinent (par exemple certaines brigades), et doit être documentée dans `assets.ts`.
- Le fallback `?` ne doit pas casser la sélection, l'affichage du niveau ou l'enregistrement de l'amélioration.

## 5. Correspondance des niveaux (`src/components/UpgradeForm.tsx`)

Une image correcte ne signifie pas que le niveau sera reconnu. Pour chaque nouvel élément ou renommage :

1. Vérifier le nom exact renvoyé dans `playerLevels` par l'API Supercell.
2. Ajouter la traduction correspondante dans `apiNames` si nécessaire (anglais API → français affiché).
3. Vérifier que `dataName()` renvoie le nom anglais exact attendu par les données de progression chargées via `/api/game-data?type=...`.
4. Vérifier que `dataKind()` choisit la bonne famille (`spells`, `troops`, `squads`, `buildings`, `traps` ou `heroes`).
5. Vérifier que l'entrée existe réellement dans le fichier de données de progression et que ses enregistrements contiennent les niveaux attendus.
6. Tester avec un profil joueur qui possède l'élément : le niveau actuel et le niveau maximum doivent apparaître.

Ne pas inventer de niveau, de niveau maximum ou de durée. Si l'API ou les données de progression ne fournissent pas l'information, laisser la valeur absente et conserver la possibilité de saisir une durée manuellement.

### Exemple de vérification : Floraison

Dans le code actuel, `Floraison` est le nom français du sort identifié par les données de progression comme `Overgrowth Spell` :

- Catalogue : une seule entrée `Floraison`, catégorie `spell`.
- `apiNames` : `Overgrowth Spell` doit être associé à `Floraison` pour traduire le nom API.
- `dataName()` : `Floraison` doit retourner `Overgrowth Spell`.
- `assets.ts` : `floraison` doit pointer vers l'identifiant d'image réellement publié pour ce sort dans ClashKing Assets.
- La présence d'un niveau doit être testée séparément de la présence de l'image.

Ne pas ajouter `Bloom`, `Bloom Spell`, `Blooming Spell` ou `Surcroissance` comme nouveaux éléments indépendants sans preuve qu'il s'agit de noms distincts dans les sources utilisées. Les alias éventuels doivent être justifiés par les données réelles.

## 6. Procédure obligatoire pour ajouter ou corriger un élément

Utiliser cette checklist avant de considérer le correctif terminé :

- [ ] Confirmer le nom français affiché et la catégorie.
- [ ] Confirmer le nom anglais exact renvoyé par l'API joueur.
- [ ] Confirmer le nom exact de l'entrée dans les données de progression.
- [ ] Confirmer le type de données chargé (`spells`, `troops`, etc.).
- [ ] Confirmer le vrai chemin de l'image dans le dépôt ClashKing Assets.
- [ ] Tester l'URL de l'image ; ne pas se contenter de deviner le slug.
- [ ] Ajouter/mettre à jour les correspondances dans `catalog.ts`, `UpgradeForm.tsx` et `assets.ts` selon le besoin.
- [ ] Vérifier qu'il n'existe pas de doublon français pour un même élément du jeu.
- [ ] Vérifier l'image dans le menu de recherche.
- [ ] Vérifier le niveau actuel et le niveau maximum avec un profil qui possède l'élément.
- [ ] Vérifier l'absence de niveau lorsque le profil ne possède pas l'élément : ne pas afficher de valeur fictive.
- [ ] Vérifier le fallback `?` lorsque toutes les URL d'image échouent.
- [ ] Lancer `npm run build` et corriger toute erreur TypeScript/build.

## 7. Règles à respecter pour les futurs correctifs

- Toujours traiter séparément **image**, **nom API** et **données de niveau/durée**.
- Toujours vérifier les identifiants anglais dans les sources, ne jamais traduire un nom français en slug au hasard.
- Ne pas supposer qu'un suffixe `_spell`, un tiret ou un underscore existe : vérifier le vrai chemin.
- Ne pas supprimer une variante d'URL existante sans vérifier qu'elle n'est plus utilisée.
- Ne pas ajouter de SVG ni de fallback local d'illustration pour les éléments du jeu : afficher `?` si aucune image n'est disponible.
- Ne pas confondre une image manquante avec une donnée API manquante : diagnostiquer les deux séparément.
- Après chaque correctif, fournir les fichiers modifiés avec leurs chemins exacts et signaler honnêtement si le build a été exécuté et réussi.

---

Dernière mise à jour : 10 décembre 2026.
