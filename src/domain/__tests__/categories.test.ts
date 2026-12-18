import {
  EXPENSE_CATEGORIES,
  getCategoryMeta,
  isExpenseCategory,
  suggestCategoryFromTitle,
} from '../categories';

describe('categories', () => {
  it('validates known category ids and falls back to other', () => {
    expect(isExpenseCategory('food')).toBe(true);
    expect(isExpenseCategory('transport')).toBe(true);
    expect(isExpenseCategory('unknown')).toBe(false);
    expect(isExpenseCategory(null)).toBe(false);

    expect(getCategoryMeta('lodging').labelFr).toBe('Hébergement');
    expect(getCategoryMeta(undefined).id).toBe('other');
    expect(EXPENSE_CATEGORIES).toHaveLength(8);
  });

  it('suggests categories from French and accent-insensitive titles', () => {
    expect(suggestCategoryFromTitle('Trattoria Da Enzo')).toBe('food');
    expect(suggestCategoryFromTitle("Café Sant'Eustachio")).toBe('food');
    expect(suggestCategoryFromTitle('Déjeuner pizza')).toBe('food');
    expect(suggestCategoryFromTitle('Taxi Fiumicino')).toBe('transport');
    expect(suggestCategoryFromTitle('Péage autoroute')).toBe('transport');
    expect(suggestCategoryFromTitle('Hôtel Rome centre')).toBe('lodging');
    expect(suggestCategoryFromTitle('Courses Carrefour')).toBe('groceries');
    expect(suggestCategoryFromTitle('Billets Colisée')).toBe('activities');
    expect(suggestCategoryFromTitle('Musée du Louvre')).toBe('activities');
    expect(suggestCategoryFromTitle('Facture électricité EDF')).toBe('bills');
    expect(suggestCategoryFromTitle('Cadeau anniversaire')).toBe('shopping');
    expect(suggestCategoryFromTitle('Divers inconnu')).toBe('other');
    expect(suggestCategoryFromTitle('')).toBe('other');
  });
});
