export const accountTypes = {
  checking: { label: 'Compte chèques', icon: 'ph-bank', tone: 'blue' },
  savings: { label: 'Compte d’épargne', icon: 'ph-piggy-bank', tone: 'green' },
  credit: { label: 'Carte de crédit', icon: 'ph-credit-card', tone: 'violet' },
};

export const categories = {
  groceries: { label: 'Épicerie', icon: 'ph-shopping-cart', tone: 'green' },
  income: { label: 'Revenus', icon: 'ph-arrow-down-left', tone: 'green' },
  dining: { label: 'Restaurants', icon: 'ph-coffee', tone: 'sand' },
  bills: { label: 'Factures', icon: 'ph-lightning', tone: 'violet' },
  transport: { label: 'Transport', icon: 'ph-train', tone: 'blue' },
  housing: { label: 'Logement', icon: 'ph-house', tone: 'blue' },
  shopping: { label: 'Achats', icon: 'ph-shopping-bag', tone: 'violet' },
  entertainment: { label: 'Loisirs', icon: 'ph-music-note', tone: 'violet' },
  transfer: { label: 'Virements', icon: 'ph-arrows-left-right', tone: 'blue' },
  other: { label: 'Autre', icon: 'ph-dots-three', tone: 'sand' },
};

type AccountType = keyof typeof accountTypes;
type Category = keyof typeof categories;

export interface BudgetAccount {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  mask: string | null;
  balanceMinor: number;
}

export interface BudgetTransaction {
  id: string;
  accountId: string;
  description: string;
  category: Category;
  date: string;
  amountMinor: number;
  pending: boolean;
}

export interface BudgetSnapshot {
  asOf: string | null;
  accounts: readonly BudgetAccount[];
  transactions: readonly BudgetTransaction[];
}

export const emptyBudget: BudgetSnapshot = { asOf: null, accounts: [], transactions: [] };

const accountTypeOrder: AccountType[] = ['checking', 'savings', 'credit'];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function readAccount(id: string, value: unknown): BudgetAccount {
  if (!isRecord(value)) throw new Error('Format de compte invalide.');

  const { name, institution, type, mask = null, balanceMinor } = value;
  if (
    typeof name !== 'string' ||
    typeof institution !== 'string' ||
    typeof type !== 'string' ||
    !Object.hasOwn(accountTypes, type) ||
    (mask !== null && (typeof mask !== 'string' || !/^\d{4}$/.test(mask))) ||
    !isAmount(balanceMinor)
  ) {
    throw new Error('Format de compte invalide.');
  }

  return { id, name, institution, type: type as AccountType, mask, balanceMinor };
}

function readTransaction(id: string, value: unknown): BudgetTransaction {
  if (!isRecord(value)) throw new Error('Format de transaction invalide.');

  const { accountId, description, category, date, amountMinor, pending = false } = value;
  if (
    typeof accountId !== 'string' ||
    typeof description !== 'string' ||
    typeof category !== 'string' ||
    !Object.hasOwn(categories, category) ||
    !isDate(date) ||
    !isAmount(amountMinor) ||
    typeof pending !== 'boolean'
  ) {
    throw new Error('Format de transaction invalide.');
  }

  return { id, accountId, description, category: category as Category, date, amountMinor, pending };
}

function records(value: unknown): [string, unknown][] {
  if (value === null || value === undefined) return [];
  if (!isRecord(value)) throw new Error('Format de collection invalide.');
  return Object.entries(value);
}

export function readBudget(value: unknown): BudgetSnapshot {
  if (value === null) return emptyBudget;
  if (!isRecord(value) || !isDate(value['asOf'])) throw new Error('Date du budget invalide.');

  const accounts = records(value['accounts'])
    .map(([id, account]) => readAccount(id, account))
    .sort(
      (a, b) =>
        accountTypeOrder.indexOf(a.type) - accountTypeOrder.indexOf(b.type) ||
        a.name.localeCompare(b.name, 'fr-CA'),
    );
  const transactions = records(value['transactions'])
    .map(([id, transaction]) => readTransaction(id, transaction))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  return { asOf: value['asOf'], accounts, transactions };
}
