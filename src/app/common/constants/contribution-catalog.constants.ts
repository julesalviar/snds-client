export const CONTRIBUTION_CATALOG_LIMITS = {
  maxNameLength: 200,
  maxCodeLength: 100,
  minOrder: 0,
} as const;

export const CONTRIBUTION_CATALOG_UI = {
  dialogWidthSm: '420px',
  dialogWidthMd: '440px',
  snackbarDurationSuccessMs: 3000,
  snackbarDurationErrorMs: 5000,
  snackbarDurationActionMs: 6500,
} as const;

export const CONTRIBUTION_CATALOG_MESSAGES = {
  loadError: 'Failed to load Menu of Needs catalog.',
  createCategoryError: 'Failed to create category.',
  updateCategoryError: 'Failed to update category.',
  updateCategoryStatusError: 'Failed to update category status.',
  deleteCategoryError: 'Failed to delete category.',
  deactivateError: 'Failed to deactivate.',
  addItemError: 'Failed to add item.',
  updateItemError: 'Failed to update item.',
  toggleItemStatusError: 'Failed to toggle item status.',
  deleteItemError: 'Failed to delete item.',
  deleteCategoryTitle: 'Delete Category',
  deleteItemTitle: 'Delete Item',
  deactivateAction: 'Deactivate',
  activateAction: 'Activate',
  closeAction: 'Close',
} as const;

