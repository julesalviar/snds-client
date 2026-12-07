import { CommonModule } from '@angular/common';
import { Component, Inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ContributionCategory } from '../../common/model/contribution-catalog.model';
import {
  buildCatalogEntityForm,
  buildNormalizedNameSet,
  CatalogEntityFormResult,
  extractCatalogEntityFormResult,
} from '../../common/utils/contribution-catalog.util';

export interface CategoryFormDialogData {
  mode: 'add' | 'edit';
  category?: ContributionCategory;
  defaultOrder?: number;
  existingNames?: string[];
}

export type CategoryFormResult = CatalogEntityFormResult;

@Component({
  selector: 'app-category-form-dialog',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatSlideToggleModule,
  ],
  templateUrl: './category-form-dialog.component.html',
  styleUrl: './category-form-dialog.component.css',
})
export class CategoryFormDialogComponent {
  form: FormGroup;
  isEdit: boolean;

  constructor(
    private readonly fb: FormBuilder,
    public dialogRef: MatDialogRef<CategoryFormDialogComponent, CategoryFormResult>,
    @Inject(MAT_DIALOG_DATA) public data: CategoryFormDialogData
  ) {
    this.isEdit = data.mode === 'edit';
    const normalizedExistingNames = buildNormalizedNameSet(
      data.existingNames,
      data.category?.name,
      this.isEdit
    );
    this.form = buildCatalogEntityForm(this.fb, {
      name: data.category?.name,
      code: data.category?.code,
      order: data.category?.order ?? data.defaultOrder ?? 0,
      active: data.category?.active ?? true,
      isEdit: this.isEdit,
      normalizedExistingNames,
    });
  }

  /** True in edit mode when the (uppercased) name differs from the saved one. */
  get isRenaming(): boolean {
    if (!this.isEdit || !this.data.category) return false;
    const current = String(this.nameControl?.value ?? '').trim().toUpperCase();
    return current !== '' && current !== this.data.category.name.trim().toUpperCase();
  }

  get nameControl() {
    return this.form.get('name');
  }

  get orderControl() {
    return this.form.get('order');
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onSubmit(): void {
    const result = extractCatalogEntityFormResult(this.form, this.isEdit);
    if (!result) return;
    this.dialogRef.close(result);
  }
}
