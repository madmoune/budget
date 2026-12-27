# Budget

Application Angular en français canadien pour consulter des comptes, des cartes de crédit et leurs transactions en CAD. La démonstration utilise deux comptes, deux cartes et un historique fictif. Elle fonctionne dès le premier lancement avec la configuration incluse.

## Démarrage local

Avec Node.js 24.15 ou une version ultérieure de la série 24, installez les dépendances et lancez Angular.

```sh
npm ci
npm start
```

Ouvrez [Budget sur le serveur local](http://localhost:4200/).

La vue d’ensemble ouvre le mois courant à Toronto. Les flèches et le menu permettent de changer de mois. Sélectionnez une catégorie pour filtrer les transactions. Les virements et les opérations en attente restent visibles dans la liste complète du mois et sont exclus du bilan. Les soldes actuels figurent sous les transactions. Dans **Comptes et cartes**, chaque compte ouvre son historique. Dans **Transactions**, la recherche accepte un libellé, une catégorie, une institution, un nom de compte ou les quatre chiffres masqués.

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

## Plaid sur un PC Windows personnel

Ce mode fonctionne sans Firebase. Il nécessite Internet pour joindre Plaid. GitHub Pages et `npm start` conservent leur fonctionnement habituel.

1. Depuis le dossier du projet, lancez `npm run plaid:config` dans un terminal privé. Choisissez `sandbox` pour les essais fictifs ou `production` pour les vrais comptes avec accès Transactions activé. Saisissez le Client ID et le secret de l’environnement choisi depuis le [tableau de bord Plaid](https://dashboard.plaid.com/developers/keys). La saisie du secret est masquée.
2. Double-cliquez sur **Ouvrir Budget** sur le Bureau. Le raccourci démarre le serveur en arrière-plan si nécessaire et ouvre la session privée. Utilisez ce raccourci à la place d’un favori du navigateur. Pour recréer le raccourci, lancez `powershell.exe -NoProfile -File local/shortcut.ps1` depuis le projet. Après modification du code, quittez Budget puis lancez `npm run build` avant de rouvrir le raccourci.
3. Vérifiez le badge **Réel** ou **Test**. Cliquez sur **Ajouter une institution** et choisissez l’entrée canadienne appropriée dans Plaid Link. Répétez une seule fois par connexion pour éviter les doublons. En Sandbox, utilisez uniquement les [identifiants fictifs de Plaid](https://plaid.com/docs/sandbox/test-credentials/).
4. Le budget se synchronise à l’ouverture et après une connexion. Si le premier import est incomplet, attendez quelques minutes puis cliquez sur **Synchroniser**. Les soldes et opérations reflètent les dernières données disponibles chez Plaid. Les catégories sont approximatives. Tous les comptes transmis par Plaid sont visibles par défaut. Dans **Comptes et cartes**, cliquez sur **Masquer** pour exclure un compte et ses opérations du budget. Utilisez **Comptes masqués → Réafficher** pour les rétablir. Ce choix est conservé dans le coffre local. Les totaux utilisent les soldes connus en CAD et les opérations en CAD des comptes visibles.
5. Sous **Gérer les connexions**, utilisez **Reconnecter** pour renouveler une autorisation ou **Retirer** pour révoquer l’accès Plaid et supprimer les données locales correspondantes. Cliquez sur **Quitter** pour arrêter le serveur. Fermer uniquement l’onglet laisse le serveur actif. Toute personne ayant accès à votre session Windows peut ouvrir Budget avec le raccourci.

Le serveur écoute sur `127.0.0.1:4287`. Les clés, jetons et données sont chiffrés par Windows (DPAPI, utilisateur courant) dans `%LOCALAPPDATA%\BudgetPlaid`, hors du dépôt OneDrive. Les programmes exécutés sous votre compte Windows peuvent les déchiffrer. Les données Sandbox et Production sont séparées. Pour changer d’environnement, arrêtez le serveur et refaites la configuration. Supprimer les fichiers locaux ne révoque pas l’accès chez Plaid.

La [couverture Transactions au Canada](https://plaid.com/docs/institutions/) dépend de l’institution et du compte. Cette version ne gère pas les [retours OAuth nécessitant une adresse HTTPS enregistrée](https://plaid.com/docs/link/oauth/). Lancez `npm test` pour vérifier la synchronisation simulée et le coffre Windows sans contacter Plaid.
