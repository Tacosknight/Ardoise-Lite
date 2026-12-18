export type ExpenseCategory =
  | 'food'
  | 'groceries'
  | 'transport'
  | 'lodging'
  | 'activities'
  | 'shopping'
  | 'bills'
  | 'other';

export interface CategoryMeta {
  id: ExpenseCategory;
  labelFr: string;
  shortLabelFr: string;
  color: string;
}

export const EXPENSE_CATEGORIES: readonly CategoryMeta[] = [
  { id: 'food', labelFr: 'Restauration', shortLabelFr: 'Resto', color: '#C9A96E' },
  { id: 'groceries', labelFr: 'Courses', shortLabelFr: 'Courses', color: '#4A9B78' },
  { id: 'transport', labelFr: 'Transport', shortLabelFr: 'Transport', color: '#6C8EAD' },
  { id: 'lodging', labelFr: 'Hébergement', shortLabelFr: 'Logement', color: '#A88B57' },
  { id: 'activities', labelFr: 'Loisirs', shortLabelFr: 'Loisirs', color: '#B87D8B' },
  { id: 'shopping', labelFr: 'Achats', shortLabelFr: 'Achats', color: '#D18F5B' },
  { id: 'bills', labelFr: 'Charges', shortLabelFr: 'Charges', color: '#7A8A76' },
  { id: 'other', labelFr: 'Autre', shortLabelFr: 'Autre', color: '#8A8A93' },
] as const;

const CATEGORY_BY_ID = new Map<ExpenseCategory, CategoryMeta>(
  EXPENSE_CATEGORIES.map((c) => [c.id, c]),
);

export function isExpenseCategory(value: unknown): value is ExpenseCategory {
  return typeof value === 'string' && CATEGORY_BY_ID.has(value as ExpenseCategory);
}

export function getCategoryMeta(category: ExpenseCategory | null | undefined): CategoryMeta {
  if (category && CATEGORY_BY_ID.has(category)) {
    return CATEGORY_BY_ID.get(category)!;
  }
  return CATEGORY_BY_ID.get('other')!;
}

const KEYWORD_RULES: readonly { category: ExpenseCategory; keywords: readonly string[] }[] = [
  {
    category: 'transport',
    keywords: [
      'uber',
      'taxi',
      'bolt',
      'train',
      'sncf',
      'tgv',
      'avion',
      'vol',
      'billet avion',
      'billet train',
      'metro',
      'bus',
      'tram',
      'essence',
      'carburant',
      'diesel',
      'peage',
      'parking',
      'location voiture',
      'voiture',
      'autoroute',
      'fiumicino',
    ],
  },
  {
    category: 'lodging',
    keywords: [
      'hotel',
      'airbnb',
      'auberge',
      'camping',
      'chalet',
      'appartement',
      'logement',
      'hebergement',
      'nuit',
      'nuitee',
      'villa',
      'gite',
    ],
  },
  {
    category: 'groceries',
    keywords: [
      'courses',
      'supermarche',
      'carrefour',
      'leclerc',
      'auchan',
      'lidl',
      'monoprix',
      'franprix',
      'picard',
      'boulangerie',
      'pain',
      'marche',
      'epicerie',
      'intermarche',
      'super u',
    ],
  },
  {
    category: 'food',
    keywords: [
      'restaurant',
      'resto',
      'trattoria',
      'pizzeria',
      'pizza',
      'diner',
      'dejeuner',
      'petit dej',
      'brunch',
      'cafe',
      'glacier',
      'glace',
      'bar',
      'bistrot',
      'brasserie',
      'apero',
      'biere',
      'repas',
      'kebab',
      'sushi',
      'burger',
      'mcdo',
    ],
  },
  {
    category: 'activities',
    keywords: [
      'musee',
      'colisee',
      'cinema',
      'cine',
      'concert',
      'spectacle',
      'theatre',
      'parc',
      'forfait',
      'ski',
      'visite',
      'entree',
      'billets',
      'billet',
      'exposition',
      'bowling',
      'escape',
      'piscine',
      'plage',
      'sport',
    ],
  },
  {
    category: 'bills',
    keywords: [
      'loyer',
      'electricite',
      'edf',
      'eau',
      'gaz',
      'internet',
      'wifi',
      'fibre',
      'abonnement',
      'netflix',
      'spotify',
      'telephone',
      'assurance',
      'menage',
      'charges',
    ],
  },
  {
    category: 'shopping',
    keywords: [
      'achat',
      'shopping',
      'cadeau',
      'souvenir',
      'pharmacie',
      'vetement',
      'decathlon',
      'fnac',
      'amazon',
      'ikea',
      'bricolage',
    ],
  },
];

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Infers a default category from an expense title using accent-insensitive keyword matching.
 * Returns `'other'` when no keyword matches.
 */
export function suggestCategoryFromTitle(title: string): ExpenseCategory {
  const normalized = normalizeForMatch(title);
  if (!normalized) return 'other';
  const padded = ` ${normalized} `;

  for (const rule of KEYWORD_RULES) {
    for (const kw of rule.keywords) {
      if (padded.includes(` ${kw} `)) {
        return rule.category;
      }
    }
  }
  return 'other';
}
