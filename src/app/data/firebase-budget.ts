import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  browserSessionPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { getDatabase, onValue, ref, type Unsubscribe } from 'firebase/database';
import { readBudget } from './budget';
import type { BudgetSession, BudgetState } from './budget-store';

export function connectFirebaseBudget(
  config: FirebaseOptions,
  onState: (state: BudgetState) => void,
): BudgetSession {
  const app = initializeApp(config);
  const auth = initializeAuth(app, { persistence: browserSessionPersistence });
  const database = getDatabase(app);
  let unsubscribe: Unsubscribe | undefined;

  onAuthStateChanged(auth, (user) => {
    unsubscribe?.();
    unsubscribe = undefined;

    if (!user) {
      onState({ kind: 'signed-out' });
      return;
    }

    onState({ kind: 'loading' });
    unsubscribe = onValue(
      ref(database, `users/${user.uid}/budget`),
      (snapshot) => {
        try {
          onState({ kind: 'ready', mode: 'firebase', budget: readBudget(snapshot.val()) });
        } catch {
          onState({
            kind: 'error',
            message: 'Le format des données du budget est invalide.',
            canSignOut: true,
          });
        }
      },
      () =>
        onState({
          kind: 'error',
          message:
            'Impossible de lire le budget. Vérifiez les règles de la base de données Firebase.',
          canSignOut: true,
        }),
    );
  });

  return {
    signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
    signOut: () => signOut(auth),
  };
}
