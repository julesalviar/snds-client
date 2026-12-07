import { FormBuilder } from '@angular/forms';
import { ContributionCategory } from '../model/contribution-catalog.model';
import {
  buildCatalogEntityForm,
  buildNormalizedNameSet,
  duplicateNameValidator,
  extractCatalogEntityFormResult,
  extractHttpErrorMessage,
  filterContributionCatalog,
  sortContributionCatalog,
} from './contribution-catalog.util';

describe('contribution-catalog.util', () => {
  const fb = new FormBuilder();

  describe('buildNormalizedNameSet & duplicateNameValidator', () => {
    it('normalizes names and excludes current name in edit mode', () => {
      const addSet = buildNormalizedNameSet(['  Foods ', 'PPE', ''], 'Foods', false);
      expect(addSet.has('foods')).toBe(true);
      expect(addSet.has('ppe')).toBe(true);
      expect(addSet.size).toBe(2);

      const editSet = buildNormalizedNameSet(['Foods', 'PPE'], '  foods ', true);
      expect(editSet.has('foods')).toBe(false);
      expect(editSet.has('ppe')).toBe(true);
    });

    it('validates duplicate names case-insensitively and ignores empty input', () => {
      const existing = new Set(['foods']);
      const form = buildCatalogEntityForm(fb, {
        isEdit: false,
        normalizedExistingNames: existing,
      });

      form.get('name')?.setValue('');
      expect(duplicateNameValidator(existing)(form.get('name')!)).toBeNull();

      form.get('name')?.setValue('  FoOdS  ');
      expect(form.get('name')?.hasError('duplicateName')).toBe(true);

      form.get('name')?.setValue('Furniture');
      expect(form.get('name')?.hasError('duplicateName')).toBe(false);
    });
  });

  describe('extractCatalogEntityFormResult', () => {
    it('returns null and marks touched when form is invalid or whitespace-only', () => {
      const form = buildCatalogEntityForm(fb, {
        isEdit: false,
        normalizedExistingNames: new Set(),
      });
      expect(extractCatalogEntityFormResult(form, false)).toBeNull();
      expect(form.touched).toBe(true);

      form.get('name')?.setValue('   ');
      expect(extractCatalogEntityFormResult(form, false)).toBeNull();
    });

    it('returns create payload with optional code and clamped order', () => {
      const form = buildCatalogEntityForm(fb, {
        name: ' Digital Tools ',
        code: ' DIGITAL_TOOLS ',
        order: 3,
        isEdit: false,
        normalizedExistingNames: new Set(),
      });

      expect(extractCatalogEntityFormResult(form, false)).toEqual({
        name: 'Digital Tools',
        code: 'DIGITAL_TOOLS',
        order: 3,
      });
    });

    it('omits code and includes active in edit mode', () => {
      const form = buildCatalogEntityForm(fb, {
        name: 'Digital Tools',
        code: 'DIGITAL_TOOLS',
        order: 2,
        active: false,
        isEdit: true,
        normalizedExistingNames: new Set(),
      });

      expect(extractCatalogEntityFormResult(form, true)).toEqual({
        name: 'Digital Tools',
        order: 2,
        active: false,
      });
    });
  });

  describe('sortContributionCatalog & filterContributionCatalog', () => {
    const categories: ContributionCategory[] = [
      {
        _id: '2',
        code: 'Z_CAT',
        name: 'ZEBRA',
        order: 1,
        active: false,
        items: [
          { _id: 'i2', code: 'B', name: 'Beta', order: 2, active: true },
          { _id: 'i1', code: 'A', name: 'Alpha', order: 1, active: false },
        ],
      },
      {
        _id: '1',
        code: 'A_CAT',
        name: 'ALPHA',
        order: 0,
        active: true,
        items: [{ _id: 'i3', code: 'MASK', name: 'Face Mask', order: 0, active: true }],
      },
    ];

    it('sorts categories and nested items by order then name', () => {
      const sorted = sortContributionCatalog(categories);
      expect(sorted.map((c) => c._id)).toEqual(['1', '2']);
      expect(sorted[1].items.map((i) => i._id)).toEqual(['i1', 'i2']);
    });

    it('filters by active state and search term on category or item', () => {
      expect(filterContributionCatalog(categories, '', false).map((c) => c._id)).toEqual(['1']);
      expect(filterContributionCatalog(categories, 'z_cat', true).map((c) => c._id)).toEqual(['2']);
      expect(filterContributionCatalog(categories, 'beta', true)[0].items.length).toBe(1);
      expect(filterContributionCatalog(categories, 'nonexistent', true)).toEqual([]);
    });
  });

  describe('extractHttpErrorMessage', () => {
    it('extracts array, string, Error.message, or fallback', () => {
      expect(extractHttpErrorMessage({ error: { message: ['err1', 'err2'] } }, 'fb')).toBe(
        'err1, err2'
      );
      expect(extractHttpErrorMessage({ error: { message: 'Not found' } }, 'fb')).toBe(
        'Not found'
      );
      expect(extractHttpErrorMessage({ message: 'Network down' }, 'fb')).toBe('Network down');
      expect(extractHttpErrorMessage(null, 'Fallback')).toBe('Fallback');
    });
  });
});

