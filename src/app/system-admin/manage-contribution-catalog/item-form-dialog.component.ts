import { CommonModule } from '@angular/common';
import { Component, Inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ContributionItem } from '../../common/model/contribution-catalog.model';
import {
  buildCatalogEntityForm,
  buildNormalizedNameSet,
  CatalogEntityFormResult,
  extractCatalogEntityFormResult,
} from '../../common/utils/contribution-catalog.util';

export interface ItemFormDialogData {
  mode: 'add' | 'edit';
  categoryName: string;
  item?: ContributionItem;
  defaultOrder?: number;
  existingNames?: string[];
}

export type ItemFormResult = CatalogEntityFormResult;

@Component({
  selector: 'app-item-form-dialog',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatSlideToggleModule,
  ],
  templateUrl: './item-form-dialog.component.html',
  styleUrl: './item-form-dialog.component.css',
})
export class ItemFormDialogComponent {
  form: FormGroup;
  isEdit: boolean;
  categoryName: string;

  constructor(
    private readonly fb: FormBuilder,
    public dialogRef: MatDialogRef<ItemFormDialogComponent, ItemFormResult>,
    @Inject(MAT_DIALOG_DATA) public data: ItemFormDialogData
  ) {
    this.isEdit = data.mode === 'edit';
    this.categoryName = data.categoryName;
    const normalizedExistingNames = buildNormalizedNameSet(
      data.existingNames,
      data.item?.name,
      this.isEdit
    );
    this.form = buildCatalogEntityForm(this.fb, {
      name: data.item?.name,
      code: data.item?.code,
      order: data.item?.order ?? data.defaultOrder ?? 0,
      active: data.item?.active ?? true,
      isEdit: this.isEdit,
      normalizedExistingNames,
    });
  }

  /** True in edit mode when the name differs from the saved one. */
  get isRenaming(): boolean {
    if (!this.isEdit || !this.data.item) return false;
    const current = String(this.nameControl?.value ?? '').trim();
    return current !== '' && current !== this.data.item.name.trim();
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
