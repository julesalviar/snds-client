import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { CONTRIBUTION_CATALOG_LIMITS } from '../constants/contribution-catalog.constants';
import { ContributionCategory } from '../model/contribution-catalog.model';

export interface CatalogEntityFormResult {
  name: string;
  code?: string;
  order: number;
  active?: boolean;
}

/**
 * Builds a lowercase trimmed set of existing names for duplicate detection.
 * In edit mode, excludes the entity's own current name so unchanged saves remain valid.
 */
export function buildNormalizedNameSet(
  existingNames: string[] = [],
  currentName = '',
  isEdit = false
): Set<string> {
  const normalizedCurrent = currentName.trim().toLowerCase();
  return new Set(
    existingNames
      .map((name) => name.trim().toLowerCase())
      .filter((name) => name !== '' && (!isEdit || name !== normalizedCurrent))
  );
}

/** Validator rejecting case-insensitive duplicate names against a precomputed set. */
export function duplicateNameValidator(normalizedExistingNames: Set<string>): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim().toLowerCase();
    if (!value) return null;
    return normalizedExistingNames.has(value) ? { duplicateName: true } : null;
  };
}

/** Builds the shared reactive form used by both category and item dialogs. */
export function buildCatalogEntityForm(
  fb: FormBuilder,
  options: {
    name?: string;
    code?: string;
    order?: number;
    active?: boolean;
    isEdit: boolean;
    normalizedExistingNames: Set<string>;
  }
): FormGroup {
  return fb.group({
    name: [
      options.name ?? '',
      [
        Validators.required,
        Validators.maxLength(CONTRIBUTION_CATALOG_LIMITS.maxNameLength),
        duplicateNameValidator(options.normalizedExistingNames),
      ],
    ],
    code: [
      { value: options.code ?? '', disabled: options.isEdit },
      [Validators.maxLength(CONTRIBUTION_CATALOG_LIMITS.maxCodeLength)],
    ],
    order: [
      options.order ?? 0,
      [Validators.required, Validators.min(CONTRIBUTION_CATALOG_LIMITS.minOrder)],
    ],
    active: [options.active ?? true],
  });
}

/** Extracts normalized payload values from a valid catalog entity form. */
export function extractCatalogEntityFormResult(
  form: FormGroup,
  isEdit: boolean
): CatalogEntityFormResult | null {
  if (form.invalid) {
    form.markAllAsTouched();
    return null;
  }

  const name = String(form.get('name')?.value ?? '').trim();
  if (!name) return null;

  const rawCode = String(form.get('code')?.value ?? '').trim();
  const parsedOrder = Number(form.get('order')?.value ?? 0);
  const result: CatalogEntityFormResult = {
    name,
    order:
      Number.isFinite(parsedOrder) && parsedOrder >= CONTRIBUTION_CATALOG_LIMITS.minOrder
        ? parsedOrder
        : CONTRIBUTION_CATALOG_LIMITS.minOrder,
  };

  if (!isEdit && rawCode) {
    result.code = rawCode;
  }
  if (isEdit) {
    result.active = Boolean(form.get('active')?.value);
  }

  return result;
}

/** Sorts categories and nested items by display order, then alphabetically by name. */
export function sortContributionCatalog(
  list: ContributionCategory[]
): ContributionCategory[] {
  return [...list]
    .map((category) => ({
      ...category,
      items: [...(category.items ?? [])].sort(
        (a, b) => a.order - b.order || a.name.localeCompare(b.name)
      ),
    }))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

/** Filters categories and nested items by active visibility and search term. */
export function filterContributionCatalog(
  categories: ContributionCategory[],
  searchTerm: string,
  showInactive: boolean
): ContributionCategory[] {
  const term = searchTerm.trim().toLowerCase();

  return categories
    .filter((cat) => showInactive || cat.active)
    .map((cat) => {
      const visibleItems = (cat.items ?? []).filter(
        (item) => showInactive || item.active
      );

      if (!term) {
        return { ...cat, items: visibleItems };
      }

      const categoryMatches =
        cat.name.toLowerCase().includes(term) ||
        cat.code.toLowerCase().includes(term);

      if (categoryMatches) {
        return { ...cat, items: visibleItems };
      }

      const matchingItems = visibleItems.filter(
        (item) =>
          item.name.toLowerCase().includes(term) ||
          item.code.toLowerCase().includes(term)
      );

      return matchingItems.length > 0 ? { ...cat, items: matchingItems } : null;
    })
    .filter((cat): cat is ContributionCategory => cat !== null);
}

/** Extracts a human-readable error message from Angular HttpErrorResponse or unknown errors. */
export function extractHttpErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const errObj = error as {
      error?: { message?: string | string[] };
      message?: string;
    };
    const apiMsg = errObj.error?.message;
    if (Array.isArray(apiMsg) && apiMsg.length > 0) {
      return apiMsg.join(', ');
    }
    if (typeof apiMsg === 'string' && apiMsg.trim()) {
      return apiMsg;
    }
    if (typeof errObj.message === 'string' && errObj.message.trim()) {
      return errObj.message;
    }
  }
  return fallback;
}

