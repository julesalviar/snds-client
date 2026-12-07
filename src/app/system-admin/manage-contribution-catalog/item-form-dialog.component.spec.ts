import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import {
  ItemFormDialogComponent,
  ItemFormDialogData,
} from './item-form-dialog.component';

describe('ItemFormDialogComponent', () => {
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<ItemFormDialogComponent>>;

  function createComponent(data: ItemFormDialogData): ComponentFixture<ItemFormDialogComponent> {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    TestBed.configureTestingModule({
      imports: [ItemFormDialogComponent, NoopAnimationsModule],
      providers: [
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    const fixture = TestBed.createComponent(ItemFormDialogComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('creates an item in add mode with category context', () => {
    const fixture = createComponent({
      mode: 'add',
      categoryName: 'DIGITAL TOOLS',
      defaultOrder: 1,
      existingNames: ['Laptop'],
    });
    const component = fixture.componentInstance;

    expect(component.categoryName).toBe('DIGITAL TOOLS');
    component.nameControl?.setValue('Tablet PC');
    component.onSubmit();

    expect(dialogRefSpy.close).toHaveBeenCalledWith({
      name: 'Tablet PC',
      order: 1,
    });
  });

  it('prevents duplicate item names and supports cancel', () => {
    const fixture = createComponent({
      mode: 'add',
      categoryName: 'DIGITAL TOOLS',
      existingNames: ['Laptop'],
    });
    const component = fixture.componentInstance;

    component.nameControl?.setValue('laptop');
    expect(component.nameControl?.hasError('duplicateName')).toBe(true);
    component.onSubmit();
    expect(dialogRefSpy.close).not.toHaveBeenCalled();

    component.onCancel();
    expect(dialogRefSpy.close).toHaveBeenCalledWith();
  });

  it('updates an item in edit mode', () => {
    const fixture = createComponent({
      mode: 'edit',
      categoryName: 'DIGITAL TOOLS',
      item: {
        _id: 'i1',
        code: 'TABLET_PC',
        name: 'Tablet PC',
        order: 0,
        active: true,
      },
      existingNames: ['Tablet PC'],
    });
    const component = fixture.componentInstance;

    expect(component.form.get('code')?.disabled).toBe(true);
    expect(component.orderControl?.value).toBe(0);
    component.nameControl?.setValue('Android Tablet');
    component.form.get('active')?.setValue(false);
    component.onSubmit();

    expect(dialogRefSpy.close).toHaveBeenCalledWith({
      name: 'Android Tablet',
      order: 0,
      active: false,
    });
  });

  it('shows the rename note only when an existing item name changes', () => {
    const fixture = createComponent({
      mode: 'edit',
      categoryName: 'DIGITAL TOOLS',
      item: { _id: 'i1', code: 'TABLET_PC', name: 'Tablet PC', order: 0, active: true },
      existingNames: ['Tablet PC'],
    });
    const component = fixture.componentInstance;
    const note = () => fixture.nativeElement.querySelector('.rename-note');

    fixture.detectChanges();
    expect(component.isRenaming).toBe(false);
    expect(note()).toBeNull();

    component.nameControl?.setValue('  Tablet PC ');
    fixture.detectChanges();
    expect(note()).toBeNull();

    component.nameControl?.setValue('Android Tablet');
    fixture.detectChanges();
    expect(component.isRenaming).toBe(true);
    expect(note()?.textContent).toContain('existing school needs and engagements');
  });

  it('never shows the rename note in add mode', () => {
    const fixture = createComponent({
      mode: 'add',
      categoryName: 'DIGITAL TOOLS',
      existingNames: [],
    });
    fixture.componentInstance.nameControl?.setValue('Tablet PC');
    fixture.detectChanges();
    expect(fixture.componentInstance.isRenaming).toBe(false);
    expect(fixture.nativeElement.querySelector('.rename-note')).toBeNull();
  });
});
