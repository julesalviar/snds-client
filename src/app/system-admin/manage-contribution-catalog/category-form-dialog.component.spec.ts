import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import {
  CategoryFormDialogComponent,
  CategoryFormDialogData,
} from './category-form-dialog.component';

describe('CategoryFormDialogComponent', () => {
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<CategoryFormDialogComponent>>;

  function createComponent(data: CategoryFormDialogData): ComponentFixture<CategoryFormDialogComponent> {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    TestBed.configureTestingModule({
      imports: [CategoryFormDialogComponent, NoopAnimationsModule],
      providers: [
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    const fixture = TestBed.createComponent(CategoryFormDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('creates a category in add mode and closes with payload', () => {
    const fixture = createComponent({
      mode: 'add',
      defaultOrder: 4,
      existingNames: ['FOODS'],
    });
    const component = fixture.componentInstance;

    expect(component.isEdit).toBe(false);
    component.nameControl?.setValue('Digital Tools');
    component.form.get('code')?.setValue('DIGITAL_TOOLS');
    component.onSubmit();

    expect(dialogRefSpy.close).toHaveBeenCalledWith({
      name: 'Digital Tools',
      code: 'DIGITAL_TOOLS',
      order: 4,
    });
  });

  it('rejects duplicate names and closes without value on cancel', () => {
    const fixture = createComponent({
      mode: 'add',
      existingNames: ['FOODS'],
    });
    const component = fixture.componentInstance;

    component.nameControl?.setValue('foods');
    expect(component.nameControl?.hasError('duplicateName')).toBe(true);

    component.onSubmit();
    expect(dialogRefSpy.close).not.toHaveBeenCalled();

    component.onCancel();
    expect(dialogRefSpy.close).toHaveBeenCalledWith();
  });

  it('disables code and includes active flag in edit mode', () => {
    const fixture = createComponent({
      mode: 'edit',
      category: {
        _id: 'c1',
        code: 'FOODS',
        name: 'FOODS',
        order: 2,
        active: true,
        items: [],
      },
      existingNames: ['FOODS', 'PPE'],
    });
    const component = fixture.componentInstance;

    expect(component.form.get('code')?.disabled).toBe(true);
    expect(component.orderControl?.value).toBe(2);
    component.form.get('active')?.setValue(false);
    component.onSubmit();

    expect(dialogRefSpy.close).toHaveBeenCalledWith({
      name: 'FOODS',
      order: 2,
      active: false,
    });
  });

  it('shows the rename note only when the uppercased category name changes', () => {
    const fixture = createComponent({
      mode: 'edit',
      category: { _id: 'c1', code: 'FOODS', name: 'FOODS', order: 2, active: true, items: [] },
      existingNames: ['FOODS', 'PPE'],
    });
    const component = fixture.componentInstance;
    const note = () => fixture.nativeElement.querySelector('.rename-note');

    component.nameControl?.setValue('foods');
    fixture.detectChanges();
    expect(component.isRenaming).toBe(false);
    expect(note()).toBeNull();

    component.nameControl?.setValue('FOOD AND NUTRITION');
    fixture.detectChanges();
    expect(component.isRenaming).toBe(true);
    expect(note()?.textContent).toContain('existing school needs');
  });
});
