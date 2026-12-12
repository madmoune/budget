# Budget

Application Angular en français canadien pour consulter des comptes, des cartes de crédit et leurs transactions en CAD. La démonstration utilise deux comptes, deux cartes et un historique fictif. Elle fonctionne dès le premier lancement avec la configuration incluse.

## Démarrage local

Avec Node.js 24.15 ou une version ultérieure de la série 24, installez les dépendances et lancez Angular.

```sh
npm ci
npm start
```

Ouvrez [Budget sur le serveur local](http://localhost:4200/).

Le tableau de bord affiche le solde net, les entrées et sorties des 30 ou 90 derniers jours, puis les transactions récentes. Dans **Comptes et cartes**, chaque compte ouvre son historique. Dans **Transactions**, la recherche accepte un libellé, une catégorie, une institution, un nom de compte ou les quatre chiffres masqués.

## GitHub Pages

Le workflow [Publier Budget sur GitHub Pages](.github/workflows/pages.yml) compile Angular au chemin du site et déploie le contenu de `dist/budget/browser`. Les URLs Angular utilisent le fragment (`#/transactions`) pour permettre les accès directs et l’actualisation sur un hébergement statique.

Le dépôt `madmoune/budget` utilise **GitHub Actions** comme source de publication. Chaque push sur `main` déclenche le workflow. Vous pouvez aussi le lancer depuis l’onglet **Actions**. Pour une copie du dépôt, choisissez **GitHub Actions** dans **Settings → Pages → Build and deployment → Source**.

Une fois publié, le site sera accessible sur [Budget sur GitHub Pages](https://madmoune.github.io/budget/). [Configuration d’un workflow Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

La commande suivante reproduit la compilation Pages en local.

```sh
npm run build -- --base-href /budget/
```

## Firebase Realtime Database

1. Créez une application Web et une base **Realtime Database** en mode verrouillé dans votre projet Firebase.
2. Activez **Authentication → Sign-in method → Email/Password** et créez votre utilisateur dans **Authentication → Users**. Notez son UID.
3. Connectez la CLI Firebase et déployez les règles du dépôt. Remplacez `ID_DU_PROJET` par votre identifiant Firebase.

   ```sh
   npx firebase-tools login
   npx firebase-tools deploy --only database --project ID_DU_PROJET
   ```

4. Placez les données sous `users/<UID>/budget`. Pour essayer la connexion avec un UID de test dont le budget est vide, vous pouvez importer [l’exemple fictif](src/app/data/demo-budget.json) avec la CLI. Remplacez `UID_DE_TEST` par l’UID créé dans Firebase Authentication.

   ```sh
   npx firebase-tools database:set /users/UID_DE_TEST/budget src/app/data/demo-budget.json --project ID_DU_PROJET
   ```

5. Dans [budget-config.json](public/budget-config.json), remplacez `null` par la configuration publique de l’application Web. Les champs utilisés sont `apiKey`, `authDomain`, `projectId`, `databaseURL` et `appId`. Relancez Angular en local ou publiez une nouvelle version sur Pages.

L’application demande alors une connexion par courriel et observe le budget en temps réel. Les [règles de la base](database.rules.json) autorisent uniquement la lecture du budget associé à l’UID connecté. L’écriture est réservée aux outils d’administration et au futur serveur. Conservez les données bancaires et les clés de compte de service en dehors du dépôt. [Firebase Authentication](https://firebase.google.com/docs/auth/web/password-auth), [lecture en temps réel](https://firebase.google.com/docs/database/web/read-and-write).

### Format des données

- `asOf` donne la date de référence des soldes au format `AAAA-MM-JJ`.
- `accounts` et `transactions` sont des objets indexés respectivement par identifiant de compte et de transaction. `accountId` relie une transaction à son compte. `mask` est facultatif et contient les quatre derniers chiffres lorsqu’il est renseigné.
- `balanceMinor` et `amountMinor` sont des entiers en cents CAD. Une dette de carte ou une dépense a un montant négatif. Un crédit au compte ou un remboursement a un montant positif.
- Les transactions `transfer` et celles marquées `pending: true` restent visibles dans l’historique. Le calcul des entrées et sorties les exclut.

## Intégration Plaid

L’étape suivante consiste à utiliser Plaid Link dans Angular avec un serveur qui vérifie la session Firebase, conserve les jetons d’accès et appelle `/transactions/sync`. Le serveur normalisera les soldes et transactions puis les écrira dans Firebase Realtime Database. [Intégration Plaid Transactions](https://plaid.com/docs/transactions/add-to-app/).
