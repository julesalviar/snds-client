/**
 * Tree shape used by reference_data.contributionTree and home widget counts.
 * `code` is the stable catalog identity (never changes); `name` is a display label
 * that admins may rename.
 */
export interface ContributionTreeNode {
  code?: string;
  name: string;
  children?: ContributionTreeNode[];
  expanded?: boolean;
  count?: number;
}

/** Flat option for home search autocomplete (type → specific). */
export interface ContributionSearchOption {
  type: string;
  specific: string;
  typeCode?: string;
  specificCode?: string;
  count?: number;
}

/** A catalog item together with its category, by code and current name. */
export interface ContributionSelection {
  categoryCode?: string;
  categoryName: string;
  itemCode?: string;
  itemName: string;
}

/** Row from the contribution counts widget endpoint. */
export interface ContributionCountRow {
  contributionCategoryCode?: string | null;
  contributionItemCode?: string | null;
  /** Category name (lets rows without codes match the right category). */
  contributionType?: string | null;
  specificContribution: string;
  count: number;
}

/** Normalize contribution names for matching (trim, collapse spaces, lowercase). */
export function normalizeContributionKey(value: string): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/** Case-insensitive substring filter for contribution type/specific lists. */
export function filterContributionOptions(options: string[], query: string): string[] {
  const filterValue = (query ?? '').trim().toLowerCase();
  if (!filterValue) {
    return [...options];
  }
  return options.filter((option) => option.toLowerCase().includes(filterValue));
}

/** Flatten tree into searchable leaf options with optional unmet-need counts. */
export function flattenContributionTree(
  tree: ContributionTreeNode[],
): ContributionSearchOption[] {
  return tree.flatMap((node) =>
    (node.children ?? []).map((child) => ({
      type: node.name,
      specific: child.name,
      ...(node.code ? { typeCode: node.code } : {}),
      ...(child.code ? { specificCode: child.code } : {}),
      count: child.count,
    })),
  );
}

/** Filter flat search options by type or specific contribution name. */
export function filterContributionSearchOptions(
  options: ContributionSearchOption[],
  query: string,
): ContributionSearchOption[] {
  const q = (query ?? '').trim().toLowerCase();
  if (!q) {
    return [...options];
  }
  return options.filter(
    (opt) =>
      opt.specific.toLowerCase().includes(q) ||
      opt.type.toLowerCase().includes(q),
  );
}

function codeKey(categoryCode?: string | null, itemCode?: string | null): string {
  return `${categoryCode ?? ''}::${itemCode ?? ''}`;
}

/**
 * Map unmet-need counts onto leaf nodes.
 * Rows with codes match by (category code, item code), so renamed items keep their
 * counts. Rows without codes (needs not yet backfilled) match by normalized category
 * and item name, using the same rules as `findContribution`: a row is counted on one
 * leaf at most, never on every category that has an item with that name.
 * Preserves each node's expanded state (home tree stays collapsed by default).
 */
export function mapCountsToContributionTree(
  tree: ContributionTreeNode[],
  counts: ContributionCountRow[],
): ContributionTreeNode[] {
  const countByCode = new Map<string, number>();
  const countByName = new Map<string, number>();
  const nameKey = (categoryName: string, itemName: string) =>
    `${normalizeContributionKey(categoryName)}::${normalizeContributionKey(itemName)}`;
  const add = (map: Map<string, number>, key: string, count: number) =>
    map.set(key, (map.get(key) ?? 0) + (count > 0 ? count : 0));

  for (const row of counts) {
    if (row.contributionItemCode) {
      add(countByCode, codeKey(row.contributionCategoryCode, row.contributionItemCode), row.count);
      continue;
    }
    const match = findContribution(tree, {
      categoryName: row.contributionType,
      itemName: row.specificContribution,
    });
    if (match) add(countByName, nameKey(match.categoryName, match.itemName), row.count);
  }

  return tree.map((node) => {
    const children = node.children?.map((child) => {
      const trimmedName = (child.name ?? '').trim().replace(/\s+/g, ' ');
      const byCode = child.code ? countByCode.get(codeKey(node.code, child.code)) : undefined;
      const byName = countByName.get(nameKey(node.name, trimmedName));
      const count =
        byCode != null || byName != null ? (byCode ?? 0) + (byName ?? 0) : undefined;
      return {
        ...child,
        name: trimmedName || child.name,
        count: count != null && count > 0 ? count : undefined,
      };
    });
    const trimmedParent = (node.name ?? '').trim().replace(/\s+/g, ' ');
    return {
      ...node,
      name: trimmedParent || node.name,
      children,
      expanded: !!node.expanded,
    };
  });
}

/**
 * Find a contribution in the tree by codes (preferred) or by names (legacy links,
 * stale snapshots). Name matching is case/whitespace-insensitive. When the category
 * name is in the tree the item must be under it; otherwise an item name alone only
 * matches when it is unique across categories.
 */
export function findContribution(
  tree: ContributionTreeNode[] | null | undefined,
  ref: {
    categoryCode?: string | null;
    itemCode?: string | null;
    categoryName?: string | null;
    itemName?: string | null;
  },
): ContributionSelection | null {
  const nodes = tree ?? [];
  const toSelection = (node: ContributionTreeNode, child: ContributionTreeNode) => ({
    categoryCode: node.code,
    categoryName: node.name,
    itemCode: child.code,
    itemName: child.name,
  });

  if (ref.itemCode) {
    const hits = nodes.flatMap((node) =>
      (node.children ?? [])
        .filter(
          (child) =>
            child.code === ref.itemCode && (!ref.categoryCode || node.code === ref.categoryCode),
        )
        .map((child) => toSelection(node, child)),
    );
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) return null;
  }

  const itemKey = normalizeContributionKey(ref.itemName ?? '');
  if (!itemKey) return null;
  const categoryKey = normalizeContributionKey(ref.categoryName ?? '');
  const byName = nodes.flatMap((node) =>
    (node.children ?? [])
      .filter((child) => normalizeContributionKey(child.name) === itemKey)
      .map((child) => ({ node, child })),
  );
  const knownCategory =
    !!categoryKey && nodes.some((node) => normalizeContributionKey(node.name) === categoryKey);
  // Never move a selection into another category that happens to have the same item.
  const pick = knownCategory
    ? byName.filter(({ node }) => normalizeContributionKey(node.name) === categoryKey)
    : byName;
  return pick.length === 1 ? toSelection(pick[0].node, pick[0].child) : null;
}
