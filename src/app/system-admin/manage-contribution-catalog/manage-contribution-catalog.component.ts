import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  ViewEncapsulation,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import {
  MatSlideToggleChange,
  MatSlideToggleModule,
} from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom, take } from 'rxjs';
import { ConfirmDialogComponent } from '../../common/components/confirm-dialog/confirm-dialog.component';
import {
  CONTRIBUTION_CATALOG_MESSAGES,
  CONTRIBUTION_CATALOG_UI,
} from '../../common/constants/contribution-catalog.constants';
import {
  ContributionCategory,
  ContributionItem,
} from '../../common/model/contribution-catalog.model';
import { ContributionCatalogService } from '../../common/services/contribution-catalog.service';
import {
  extractHttpErrorMessage,
  filterContributionCatalog,
  sortContributionCatalog,
} from '../../common/utils/contribution-catalog.util';
import { ConfirmDeleteDialogComponent } from '../../table-button-dialog/confirm-delete-dialog/confirm-delete-dialog.component';
import {
  CategoryFormDialogComponent,
  CategoryFormResult,
} from './category-form-dialog.component';
import {
  ItemFormDialogComponent,
  ItemFormResult,
} from './item-form-dialog.component';

@Component({
  selector: 'app-manage-contribution-catalog',
  imports: [
    CommonModule,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatExpansionModule,
    MatTableModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MatTooltipModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    MatChipsModule,
  ],
  templateUrl: './manage-contribution-catalog.component.html',
  styleUrl: './manage-contribution-catalog.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageContributionCatalogComponent implements OnInit {
  categories: ContributionCategory[] = [];
  filteredCategories: ContributionCategory[] = [];
  isLoading = true;
  isSaving = false;
  searchTerm = '';
  showInactive = true;
  expandAll = false;
  readonly itemColumns: string[] = ['order', 'name', 'code', 'status', 'actions'];

  constructor(
    private readonly catalogService: ContributionCatalogService,
    private readonly dialog: MatDialog,
    private readonly snackBar: MatSnackBar,
    private readonly cdr: ChangeDetectorRef
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadCategories();
  }

  trackByCategory(_index: number, category: ContributionCategory): string {
    return category._id;
  }

  trackByItem(_index: number, item: ContributionItem): string {
    return item._id;
  }

  onSearchChange(): void {
    this.applyFilters();
  }

  onShowInactiveChange(): void {
    this.applyFilters();
  }

  private applyFilters(): void {
    this.filteredCategories = filterContributionCatalog(
      this.categories,
      this.searchTerm,
      this.showInactive
    );
  }

  get hasActiveFilters(): boolean {
    return this.searchTerm.trim() !== '' || !this.showInactive;
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.showInactive = true;
    this.applyFilters();
  }

  toggleExpandAll(): void {
    this.expandAll = !this.expandAll;
  }

  isPanelExpanded(): boolean {
    return this.expandAll || this.searchTerm.trim() !== '';
  }

  async loadCategories(): Promise<void> {
    this.isLoading = true;
    this.cdr.markForCheck();
    try {
      const list = await this.catalogService.getCategories(true);
      this.categories = sortContributionCatalog(list ?? []);
      this.applyFilters();
    } catch (e: unknown) {
      this.showError(extractHttpErrorMessage(e, CONTRIBUTION_CATALOG_MESSAGES.loadError));
      this.categories = [];
      this.filteredCategories = [];
    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
    }
  }

  async openAddCategory(): Promise<void> {
    const ref = this.dialog.open(CategoryFormDialogComponent, {
      width: CONTRIBUTION_CATALOG_UI.dialogWidthMd,
      data: {
        mode: 'add',
        defaultOrder: this.categories.length,
        existingNames: this.categories.map((c) => c.name),
      },
    });

    const result: CategoryFormResult | undefined = await firstValueFrom(ref.afterClosed());
    if (!result) return;

    await this.runSavingTask(
      async () => {
        const created = await this.catalogService.createCategory({
          name: result.name,
          code: result.code,
          order: result.order,
        });
        this.categories = sortContributionCatalog([...this.categories, created]);
        this.applyFilters();
        this.showSuccess(`Category "${created.name}" created.`);
      },
      CONTRIBUTION_CATALOG_MESSAGES.createCategoryError
    );
  }

  async openEditCategory(category: ContributionCategory, event: Event): Promise<void> {
    event.stopPropagation();
    const ref = this.dialog.open(CategoryFormDialogComponent, {
      width: CONTRIBUTION_CATALOG_UI.dialogWidthMd,
      data: {
        mode: 'edit',
        category,
        existingNames: this.categories.map((c) => c.name),
      },
    });

    const result: CategoryFormResult | undefined = await firstValueFrom(ref.afterClosed());
    if (!result) return;

    await this.runSavingTask(
      async () => {
        const updated = await this.catalogService.updateCategory(category._id, {
          name: result.name,
          order: result.order,
          active: result.active,
        });
        this.replaceCategory(updated);
        this.showSuccess(`Category "${updated.name}" updated.`);
      },
      CONTRIBUTION_CATALOG_MESSAGES.updateCategoryError
    );
  }

  async toggleCategoryActive(category: ContributionCategory, event: Event): Promise<void> {
    event.stopPropagation();
    const nextActive = !category.active;
    const actionLabel = nextActive
      ? CONTRIBUTION_CATALOG_MESSAGES.activateAction
      : CONTRIBUTION_CATALOG_MESSAGES.deactivateAction;
    const message = nextActive
      ? `Activate category "${category.name}"? This category and its active items will become visible in public and school "Create Need" menus.`
      : `Deactivate category "${category.name}"? This category and its items will be hidden from public and school "Create Need" menus, while existing historical records remain intact.`;

    const confirmRef = this.dialog.open(ConfirmDialogComponent, {
      width: CONTRIBUTION_CATALOG_UI.dialogWidthMd,
      data: {
        title: `${actionLabel} Category`,
        message,
        confirmText: actionLabel,
      },
    });

    const confirmed = await firstValueFrom(confirmRef.afterClosed());
    if (!confirmed) return;

    await this.runSavingTask(
      async () => {
        const updated = await this.catalogService.updateCategory(category._id, {
          active: nextActive,
        });
        this.replaceCategory(updated);
        this.showSuccess(
          `Category "${updated.name}" ${updated.active ? 'activated' : 'deactivated'}.`
        );
      },
      CONTRIBUTION_CATALOG_MESSAGES.updateCategoryStatusError
    );
  }

  async deleteCategory(category: ContributionCategory, event: Event): Promise<void> {
    event.stopPropagation();
    if ((category.items?.length ?? 0) > 0) {
      this.showError(
        `Cannot delete "${category.name}" while it has ${category.items.length} child item(s). Delete all items first.`
      );
      return;
    }

    const confirmRef = this.dialog.open(ConfirmDeleteDialogComponent, {
      width: CONTRIBUTION_CATALOG_UI.dialogWidthSm,
      data: {
        title: CONTRIBUTION_CATALOG_MESSAGES.deleteCategoryTitle,
        message: `Permanently delete category "${category.name}"? This cannot be undone.`,
      },
    });

    const confirmed = await firstValueFrom(confirmRef.afterClosed());
    if (!confirmed) return;

    this.isSaving = true;
    this.cdr.markForCheck();
    try {
      await this.catalogService.deleteCategory(category._id);
      this.categories = this.categories.filter((c) => c._id !== category._id);
      this.applyFilters();
      this.showSuccess(`Category "${category.name}" deleted.`);
    } catch (e: unknown) {
      const message = extractHttpErrorMessage(
        e,
        CONTRIBUTION_CATALOG_MESSAGES.deleteCategoryError
      );
      if (category.active) {
        this.showDeleteBlockedWithDeactivate(message, async () => {
          const updated = await this.catalogService.updateCategory(category._id, {
            active: false,
          });
          this.replaceCategory(updated);
          this.showSuccess(`Category "${updated.name}" deactivated.`);
        });
      } else {
        this.showError(message);
      }
    } finally {
      this.isSaving = false;
      this.cdr.markForCheck();
    }
  }

  async openAddItem(category: ContributionCategory): Promise<void> {
    const ref = this.dialog.open(ItemFormDialogComponent, {
      width: CONTRIBUTION_CATALOG_UI.dialogWidthMd,
      data: {
        mode: 'add',
        categoryName: category.name,
        defaultOrder: category.items?.length ?? 0,
        existingNames: (category.items ?? []).map((i) => i.name),
      },
    });

    const result: ItemFormResult | undefined = await firstValueFrom(ref.afterClosed());
    if (!result) return;

    await this.runSavingTask(
      async () => {
        const updated = await this.catalogService.addItem(category._id, {
          name: result.name,
          code: result.code,
          order: result.order,
        });
        this.replaceCategory(updated);
        this.showSuccess(`Item "${result.name}" added to "${updated.name}".`);
      },
      CONTRIBUTION_CATALOG_MESSAGES.addItemError
    );
  }

  async openEditItem(category: ContributionCategory, item: ContributionItem): Promise<void> {
    const ref = this.dialog.open(ItemFormDialogComponent, {
      width: CONTRIBUTION_CATALOG_UI.dialogWidthMd,
      data: {
        mode: 'edit',
        categoryName: category.name,
        item,
        existingNames: (category.items ?? []).map((i) => i.name),
      },
    });

    const result: ItemFormResult | undefined = await firstValueFrom(ref.afterClosed());
    if (!result) return;

    await this.runSavingTask(
      async () => {
        const updated = await this.catalogService.updateItem(category._id, item._id, {
          name: result.name,
          order: result.order,
          active: result.active,
        });
        this.replaceCategory(updated);
        this.showSuccess(`Item "${result.name}" updated.`);
      },
      CONTRIBUTION_CATALOG_MESSAGES.updateItemError
    );
  }

  async toggleItemActive(
    category: ContributionCategory,
    item: ContributionItem,
    changeEvent?: MatSlideToggleChange
  ): Promise<void> {
    if (changeEvent) {
      // Revert visual toggle immediately; state updates only after confirmation and API success.
      changeEvent.source.checked = item.active;
    }

    const nextActive = !item.active;
    const actionLabel = nextActive
      ? CONTRIBUTION_CATALOG_MESSAGES.activateAction
      : CONTRIBUTION_CATALOG_MESSAGES.deactivateAction;
    const message = nextActive
      ? `Activate "${item.name}"? It will become visible and selectable in public and school "Create Need" menus.`
      : `Deactivate "${item.name}"? It will be hidden from public and school "Create Need" menus, while existing historical school needs and reports will remain intact.`;

    const confirmRef = this.dialog.open(ConfirmDialogComponent, {
      width: CONTRIBUTION_CATALOG_UI.dialogWidthMd,
      data: {
        title: `${actionLabel} Item`,
        message,
        confirmText: actionLabel,
      },
    });

    const confirmed = await firstValueFrom(confirmRef.afterClosed());
    if (!confirmed) return;

    await this.runSavingTask(
      async () => {
        const updated = await this.catalogService.toggleItemActive(category._id, item._id);
        this.replaceCategory(updated);
        const updatedItem = updated.items?.find((i) => i._id === item._id);
        const isNowActive = updatedItem ? updatedItem.active : nextActive;
        this.showSuccess(
          `Item "${item.name}" ${isNowActive ? 'activated' : 'deactivated'}.`
        );
      },
      CONTRIBUTION_CATALOG_MESSAGES.toggleItemStatusError
    );
  }

  async deleteItem(category: ContributionCategory, item: ContributionItem): Promise<void> {
    const confirmRef = this.dialog.open(ConfirmDeleteDialogComponent, {
      width: CONTRIBUTION_CATALOG_UI.dialogWidthSm,
      data: {
        title: CONTRIBUTION_CATALOG_MESSAGES.deleteItemTitle,
        message: `Permanently delete item "${item.name}" from "${category.name}"? This cannot be undone.`,
      },
    });

    const confirmed = await firstValueFrom(confirmRef.afterClosed());
    if (!confirmed) return;

    this.isSaving = true;
    this.cdr.markForCheck();
    try {
      const updated = await this.catalogService.deleteItem(category._id, item._id);
      this.replaceCategory(updated);
      this.showSuccess(`Item "${item.name}" deleted.`);
    } catch (e: unknown) {
      const message = extractHttpErrorMessage(
        e,
        CONTRIBUTION_CATALOG_MESSAGES.deleteItemError
      );
      if (item.active) {
        this.showDeleteBlockedWithDeactivate(message, async () => {
          const updated = await this.catalogService.toggleItemActive(category._id, item._id);
          this.replaceCategory(updated);
          this.showSuccess(`Item "${item.name}" deactivated.`);
        });
      } else {
        this.showError(message);
      }
    } finally {
      this.isSaving = false;
      this.cdr.markForCheck();
    }
  }

  private async runSavingTask(
    task: () => Promise<void>,
    fallbackError: string
  ): Promise<void> {
    this.isSaving = true;
    this.cdr.markForCheck();
    try {
      await task();
    } catch (e: unknown) {
      this.showError(extractHttpErrorMessage(e, fallbackError));
    } finally {
      this.isSaving = false;
      this.cdr.markForCheck();
    }
  }

  private replaceCategory(updated: ContributionCategory): void {
    const exists = this.categories.some((c) => c._id === updated._id);
    const next = exists
      ? this.categories.map((c) => (c._id === updated._id ? updated : c))
      : [...this.categories, updated];
    this.categories = sortContributionCatalog(next);
    this.applyFilters();
    this.cdr.markForCheck();
  }

  private showSuccess(message: string): void {
    this.snackBar.open(message, CONTRIBUTION_CATALOG_MESSAGES.closeAction, {
      duration: CONTRIBUTION_CATALOG_UI.snackbarDurationSuccessMs,
      horizontalPosition: 'end',
      verticalPosition: 'top',
    });
  }

  private showError(message: string): void {
    this.snackBar.open(message, CONTRIBUTION_CATALOG_MESSAGES.closeAction, {
      duration: CONTRIBUTION_CATALOG_UI.snackbarDurationErrorMs,
      horizontalPosition: 'end',
      verticalPosition: 'top',
      panelClass: ['error-snackbar'],
    });
  }

  private showDeleteBlockedWithDeactivate(
    message: string,
    onDeactivate: () => Promise<void>
  ): void {
    const ref = this.snackBar.open(
      message,
      CONTRIBUTION_CATALOG_MESSAGES.deactivateAction,
      {
        duration: CONTRIBUTION_CATALOG_UI.snackbarDurationActionMs,
        horizontalPosition: 'end',
        verticalPosition: 'top',
        panelClass: ['error-snackbar'],
      }
    );
    ref
      .onAction()
      .pipe(take(1))
      .subscribe(() => {
        void this.runSavingTask(
          onDeactivate,
          CONTRIBUTION_CATALOG_MESSAGES.deactivateError
        );
      });
  }
}
