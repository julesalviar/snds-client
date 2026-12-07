import {
  findContribution,
  filterContributionOptions,
  filterContributionSearchOptions,
  flattenContributionTree,
  mapCountsToContributionTree,
  normalizeContributionKey,
} from './contribution-tree.util';

describe('contribution-tree.util', () => {
  describe('normalizeContributionKey', () => {
    it('trims, lowercases, and collapses spaces', () => {
      expect(normalizeContributionKey('  Fans  ')).toBe('fans');
      expect(normalizeContributionKey('Fire   Extinguisher')).toBe('fire extinguisher');
    });
  });

  describe('filterContributionOptions', () => {
    it('filters by case-insensitive substring', () => {
      const options = ['INFRASTRUCTURE', 'FURNITURE', 'APPLIANCES'];
      expect(filterContributionOptions(options, 'furn')).toEqual(['FURNITURE']);
      expect(filterContributionOptions(options, '')).toEqual(options);
    });
  });

  describe('flattenContributionTree / filterContributionSearchOptions', () => {
    const tree = [
      {
        name: 'INFRASTRUCTURE',
        children: [
          { name: 'Classroom', count: 2 },
          { name: 'Fence' },
        ],
      },
      {
        name: 'FURNITURE',
        children: [{ name: 'Chairs', count: 5 }],
      },
    ];

    it('flattens type → specific options', () => {
      expect(flattenContributionTree(tree)).toEqual([
        { type: 'INFRASTRUCTURE', specific: 'Classroom', count: 2 },
        { type: 'INFRASTRUCTURE', specific: 'Fence', count: undefined },
        { type: 'FURNITURE', specific: 'Chairs', count: 5 },
      ]);
    });

    it('filters by type or specific name', () => {
      const flat = flattenContributionTree(tree);
      expect(filterContributionSearchOptions(flat, 'chair')).toEqual([
        { type: 'FURNITURE', specific: 'Chairs', count: 5 },
      ]);
      expect(filterContributionSearchOptions(flat, 'infra').length).toBe(2);
    });
  });

  describe('mapCountsToContributionTree', () => {
    it('maps leaf counts with normalized name matching and leaves parents collapsed', () => {
      const tree = [
        {
          name: 'Parent',
          children: [{ name: 'Books' }, { name: 'Chairs ' }, { name: 'Desks' }],
        },
        {
          name: 'Empty',
          children: [{ name: 'Unused' }],
        },
      ];
      const counts = [
        { specificContribution: 'Books', count: 3 },
        { specificContribution: 'Chairs', count: 2 },
        { specificContribution: 'Desks', count: 0 },
      ];

      const result = mapCountsToContributionTree(tree, counts);

      expect(result[0].count).toBeUndefined();
      expect(result[0].expanded).toBe(false);
      expect(result[0].children?.[0].count).toBe(3);
      expect(result[0].children?.[1].name).toBe('Chairs');
      expect(result[0].children?.[1].count).toBe(2);
      expect(result[0].children?.[2].count).toBeUndefined();
      expect(result[1].count).toBeUndefined();
      expect(result[1].expanded).toBe(false);
    });
  });

  describe('mapCountsToContributionTree with codes', () => {
    it('matches coded rows by codes even after a rename, and legacy rows by name', () => {
      const tree = [
        {
          code: 'TECHNOLOGY',
          name: 'TECHNOLOGY',
          children: [
            { code: 'LAPTOP', name: 'Laptop (renamed)' },
            { code: 'TENT', name: 'Tent' },
          ],
        },
        {
          code: 'APPLIANCES',
          name: 'APPLIANCES',
          children: [{ code: 'LAPTOP', name: 'Laptop (renamed)' }],
        },
      ];
      const counts = [
        {
          contributionCategoryCode: 'TECHNOLOGY',
          contributionItemCode: 'LAPTOP',
          specificContribution: 'Laptop (renamed)',
          count: 4,
        },
        { specificContribution: 'Tent ', count: 1 },
        {
          contributionCategoryCode: 'TECHNOLOGY',
          contributionItemCode: 'TENT',
          specificContribution: 'Tent',
          count: 2,
        },
      ];

      const result = mapCountsToContributionTree(tree, counts);

      expect(result[0].children?.[0].count).toBe(4);
      expect(result[0].children?.[1].count).toBe(3);
      // Same item code in another category does not borrow the count.
      expect(result[1].children?.[0].count).toBeUndefined();
    });

    it('counts legacy rows once, in their own category', () => {
      const tree = [
        { code: 'APPLIANCES', name: 'APPLIANCES', children: [{ code: 'SPRINKLER', name: 'Sprinkler' }] },
        { code: 'APPLIANCES_2', name: 'APPLIANCES(2)', children: [{ code: 'SPRINKLER', name: 'Sprinkler' }] },
      ];
      const result = mapCountsToContributionTree(tree, [
        { contributionType: 'appliances(2)', specificContribution: 'sprinkler', count: 5 },
        // Ambiguous without a category: not added to both leaves.
        { specificContribution: 'Sprinkler', count: 7 },
      ]);

      expect(result[0].children?.[0].count).toBeUndefined();
      expect(result[1].children?.[0].count).toBe(5);
    });

    it('carries codes into flattened search options', () => {
      const flat = flattenContributionTree([
        { code: 'FURNITURE', name: 'FURNITURE', children: [{ code: 'CHAIRS', name: 'Chairs' }] },
      ]);
      expect(flat).toEqual([
        {
          type: 'FURNITURE',
          specific: 'Chairs',
          typeCode: 'FURNITURE',
          specificCode: 'CHAIRS',
          count: undefined,
        },
      ]);
    });
  });

  describe('findContribution', () => {
    const tree = [
      {
        code: 'TECHNOLOGY',
        name: 'TECHNOLOGY',
        children: [{ code: 'LAPTOP', name: 'Laptop' }],
      },
      {
        code: 'APPLIANCES',
        name: 'APPLIANCES',
        children: [
          { code: 'LAPTOP', name: 'Laptop' },
          { code: 'ELECTRIC_FAN', name: 'Electric Fan' },
        ],
      },
    ];

    it('finds by codes and returns current names', () => {
      expect(findContribution(tree, { categoryCode: 'APPLIANCES', itemCode: 'LAPTOP' })).toEqual({
        categoryCode: 'APPLIANCES',
        categoryName: 'APPLIANCES',
        itemCode: 'LAPTOP',
        itemName: 'Laptop',
      });
    });

    it('finds legacy names, using the category to disambiguate', () => {
      expect(findContribution(tree, { itemName: ' electric  fan ' })?.itemCode).toBe('ELECTRIC_FAN');
      expect(findContribution(tree, { itemName: 'Laptop' })).toBeNull();
      expect(
        findContribution(tree, { categoryName: 'technology', itemName: 'laptop' })?.categoryCode,
      ).toBe('TECHNOLOGY');
    });

    it('never moves an item into another category when the category is known', () => {
      expect(
        findContribution(tree, { categoryName: 'TECHNOLOGY', itemName: 'Electric Fan' }),
      ).toBeNull();
      expect(
        findContribution(tree, { categoryName: 'OLD NAME', itemName: 'Electric Fan' })?.categoryCode,
      ).toBe('APPLIANCES');
    });

    it('returns null when nothing matches', () => {
      expect(findContribution(tree, { itemCode: 'NOPE' })).toBeNull();
      expect(findContribution(null, { itemName: 'Laptop' })).toBeNull();
    });
  });
});
