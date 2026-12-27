import defaults from './categories.json';
export type CategoryCatalog = Record<
  string,
  { label: string; icon: string; tone: string; archived?: boolean }
>;
export const categories: CategoryCatalog = defaults;
export const accountTypes = {
  checking: { label: 'Compte chèques', icon: 'ph-bank', tone: 'blue' },
  savings: { label: 'Compte d’épargne', icon: 'ph-piggy-bank', tone: 'green' },
  credit: { label: 'Carte de crédit', icon: 'ph-credit-card', tone: 'violet' },
  line: { label: 'Crédit', icon: 'ph-credit-card', tone: 'violet' },
  loan: { label: 'Prêt', icon: 'ph-bank', tone: 'sand' },
  investment: { label: 'Placement', icon: 'ph-chart-line-up', tone: 'green' },
  depository: { label: 'Compte de dépôt', icon: 'ph-bank', tone: 'blue' },
  other: { label: 'Autre compte', icon: 'ph-wallet', tone: 'blue' },
};

type AccountType = keyof typeof accountTypes;

export interface BudgetAccount {
  id: string;
  name: string;
  originalName?: string;
  institution: string;
  type: AccountType;
  mask: string | null;
  currency: string | null;
  balanceMinor: number | null;
  limitMinor: number | null;
}

export interface CategorySplit {
  category: string;
  amountMinor: number;
}

export function hasCategory(t: BudgetTransaction, key: string) {
  return t.splits?.some((s) => s.category === key) ?? t.category === key;
}

export interface BudgetTransaction {
  splits?: CategorySplit[];
  id: string;
  accountId: string;
  description: string;
  comment: string;
  category: string;
  approved: boolean;
  suggestion: string;
  fromHistory?: boolean;
  date: string;
  amountMinor: number;
  budgetMinor: number | null;
  pending: boolean;
}

export interface BudgetSnapshot {
  asOf: string | null;
  accounts: readonly BudgetAccount[];
  transactions: readonly BudgetTransaction[];
}

export const emptyBudget: BudgetSnapshot = { asOf: null, accounts: [], transactions: [] };

const accountTypeOrder = Object.keys(accountTypes);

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

  const { name, institution, type, mask = null, balanceMinor, currency = 'CAD' } = value;
  if (
    typeof name !== 'string' ||
    typeof institution !== 'string' ||
    typeof type !== 'string' ||
    !Object.hasOwn(accountTypes, type) ||
    (mask !== null && (typeof mask !== 'string' || !/^\d{4}$/.test(mask))) ||
    (currency !== null && typeof currency !== 'string') ||
    (balanceMinor !== null && !isAmount(balanceMinor))
  ) {
    throw new Error('Format de compte invalide.');
  }

  const originalName =
    typeof value['originalName'] === 'string' ? value['originalName'] : undefined;
  return {
    id,
    name,
    originalName,
    institution,
    type: type as AccountType,
    mask,
    balanceMinor,
    limitMinor: isAmount(value['limitMinor']) ? value['limitMinor'] : null,
    currency,
  };
}

function readTransaction(id: string, value: unknown, catalog: CategoryCatalog): BudgetTransaction {
  if (!isRecord(value)) throw new Error('Format de transaction invalide.');

  const {
    accountId,
    description,
    category,
    date,
    amountMinor,
    budgetMinor,
    pending = false,
  } = value;
  if (
    typeof accountId !== 'string' ||
    typeof description !== 'string' ||
    typeof category !== 'string' ||
    !Object.hasOwn(catalog, category) ||
    !isDate(date) ||
    !isAmount(amountMinor) ||
    typeof pending !== 'boolean'
  ) {
    throw new Error('Format de transaction invalide.');
  }

  const splits = value['splits'];
  if (
    splits != null &&
    (!Array.isArray(splits) ||
      splits.length < 2 ||
      splits.some(
        (s) =>
          !isRecord(s) ||
          typeof s['category'] !== 'string' ||
          !Object.hasOwn(catalog, s['category']) ||
          s['category'] === 'transfer' ||
          !isAmount(s['amountMinor']) ||
          s['amountMinor'] <= 0,
      ) ||
      splits.reduce((sum, s) => sum + s.amountMinor, 0) !== (budgetMinor ?? -amountMinor))
  ) {
    throw Error('Répartition invalide.');
  }
  return {
    id,
    splits: splits ?? undefined,
    accountId,
    description,
    comment: typeof value['comment'] === 'string' ? value['comment'] : '',
    category,
    approved: value['approved'] !== false,
    suggestion:
      typeof value['suggestion'] === 'string' && Object.hasOwn(catalog, value['suggestion'])
        ? value['suggestion']
        : category,
    date,
    amountMinor,
    budgetMinor:
      isAmount(budgetMinor) && budgetMinor >= 0 && budgetMinor < -amountMinor ? budgetMinor : null,
    pending,
  };
}

function records(value: unknown): [string, unknown][] {
  if (value === null || value === undefined) return [];
  if (!isRecord(value)) throw new Error('Format de collection invalide.');
  return Object.entries(value);
}

export function readBudget(value: unknown, catalog: CategoryCatalog = categories): BudgetSnapshot {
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
    .map(([id, transaction]) => readTransaction(id, transaction, catalog))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  return { asOf: value['asOf'], accounts, transactions };
}
