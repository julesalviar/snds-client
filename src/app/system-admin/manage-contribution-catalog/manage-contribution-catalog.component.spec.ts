import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSlideToggle, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarRef, TextOnlySnackBar } from '@angular/material/snack-bar';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, Subject } from 'rxjs';
import { ContributionCategory } from '../../common/model/contribution-catalog.model';
import { ContributionCatalogService } from '../../common/services/contribution-catalog.service';
import { ManageContributionCatalogComponent } from './manage-contribution-catalog.component';

function createDialogRefStub<T>(result: T): MatDialogRef<unknown, T> {
  return { afterClosed: () => of(result) } as MatDialogRef<unknown, T>;
}

describe('ManageContributionCatalogComponent', () => {
  let component: ManageContributionCatalogComponent;
  let fixture: ComponentFixture<ManageContributionCatalogComponent>;
  let catalogService: jasmine.SpyObj<ContributionCatalogService>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;
  let snackBarSpy: jasmine.SpyObj<MatSnackBar>;
  let snackBarActionSubject: Subject<void>;

  const categoriesFixture: ContributionCategory[] = [
    {
      _id: 'cat-1',
      code: 'PPE',
      name: 'PERSONAL PROTECTIVE EQUIPMENT',
      order: 0,
      active: true,
      items: [
        { _id: 'item-1', code: 'FACE_MASK', name: 'Face Mask', order: 0, active: true },
        { _id: 'item-2', code: 'ALCOHOL', name: 'Alcohol', order: 1, active: false },
      ],
    },
    {
      _id: 'cat-2',
      code: 'LEGACY',
      name: 'LEGACY CATEGORY',
      order: 1,
      active: false,
      items: [],
    },
  ];

  beforeEach(async () => {
    catalogService = jasmine.createSpyObj('ContributionCatalogService', [
      'getCategories',
      'createCategory',
      'updateCategory',
      'deleteCategory',
      'addItem',
      'updateItem',
      'toggleItemActive',
      'deleteItem',
    ]);
    catalogService.getCategories.and.resolveTo(categoriesFixture);

    dialogSpy = jasmine.createSpyObj('MatDialog', ['open']);
    snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);
    snackBarActionSubject = new Subject<void>();
    snackBarSpy.open.and.returnValue({
      onAction: () => snackBarActionSubject.asObservable(),
    } as MatSnackBarRef<TextOnlySnackBar>);

    await TestBed.configureTestingModule({
      imports: [ManageContributionCatalogComponent, NoopAnimationsModule],
      providers: [
        { provide: ContributionCatalogService, useValue: catalogService },
        { provide: MatDialog, useValue: dialogSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
      ],
    })
      .overrideProvider(MatSnackBar, { useValue: snackBarSpy })
      .overrideProvider(MatDialog, { useValue: dialogSpy })
      .compileComponents();

    fixture = TestBed.createComponent(ManageContributionCatalogComponent);
    component = fixture.componentInstance;
    await component.ngOnInit();
    fixture.detectChanges();
  });

  it('loads categories on init and handles load failure', async () => {
    expect(catalogService.getCategories).toHaveBeenCalledWith(true);
    expect(component.categories.length).toBe(2);

    catalogService.getCategories.and.rejectWith({ error: { message: 'Server error' } });
    await component.loadCategories();
    expect(component.categories).toEqual([]);
    expect(component.filteredCategories).toEqual([]);
    expect(snackBarSpy.open).toHaveBeenCalled();
  });

  it('filters, clears filters, toggles expandAll, and preserves reference stability', () => {
    component.showInactive = false;
    component.onShowInactiveChange();
    expect(component.hasActiveFilters).toBe(true);
    expect(component.filteredCategories.length).toBe(1);

    component.searchTerm = 'mask';
    component.onSearchChange();
    expect(component.isPanelExpanded()).toBe(true);
    expect(component.filteredCategories[0].items.map((i) => i.name)).toEqual(['Face Mask']);

    component.clearFilters();
    expect(component.hasActiveFilters).toBe(false);
    expect(component.filteredCategories.length).toBe(2);

    component.toggleExpandAll();
    expect(component.expandAll).toBe(true);
    expect(component.isPanelExpanded()).toBe(true);

    const firstRef = component.filteredCategories;
    fixture.detectChanges();
    expect(component.filteredCategories).toBe(firstRef);
  });

  it('adds and edits a category, and ignores cancelled dialogs', async () => {
    dialogSpy.open.and.returnValue(createDialogRefStub(undefined));
    await component.openAddCategory();
    expect(catalogService.createCategory).not.toHaveBeenCalled();

    const created: ContributionCategory = {
      _id: 'cat-3',
      code: 'DIGITAL',
      name: 'DIGITAL',
      order: 2,
      active: true,
      items: [],
    };
    dialogSpy.open.and.returnValue(
      createDialogRefStub({ name: 'Digital', code: 'DIGITAL', order: 2 })
    );
    catalogService.createCategory.and.resolveTo(created);
    await component.openAddCategory();
    expect(component.categories.some((c) => c._id === 'cat-3')).toBe(true);

    const updated: ContributionCategory = { ...created, name: 'DIGITAL TOOLS', active: false };
    dialogSpy.open.and.returnValue(
      createDialogRefStub({ name: 'Digital Tools', order: 2, active: false })
    );
    catalogService.updateCategory.and.resolveTo(updated);
    await component.openEditCategory(created, new Event('click'));
    expect(component.categories.find((c) => c._id === 'cat-3')?.name).toBe('DIGITAL TOOLS');
  });

  it('confirms before toggling category active state and handles activation', async () => {
    dialogSpy.open.and.returnValue(createDialogRefStub(false));
    await component.toggleCategoryActive(categoriesFixture[0], new Event('click'));
    expect(catalogService.updateCategory).not.toHaveBeenCalled();

    dialogSpy.open.and.returnValue(createDialogRefStub(true));
    catalogService.updateCategory.and.resolveTo({ ...categoriesFixture[1], active: true });
    await component.toggleCategoryActive(categoriesFixture[1], new Event('click'));
    expect(catalogService.updateCategory).toHaveBeenCalledWith('cat-2', { active: true });
  });

  it('blocks non-empty category delete, deletes empty category, and offers deactivate on 400', async () => {
    await component.deleteCategory(categoriesFixture[0], new Event('click'));
    expect(catalogService.deleteCategory).not.toHaveBeenCalled();
    expect(snackBarSpy.open).toHaveBeenCalled();

    dialogSpy.open.and.returnValue(createDialogRefStub(false));
    await component.deleteCategory(categoriesFixture[1], new Event('click'));
    expect(catalogService.deleteCategory).not.toHaveBeenCalled();

    dialogSpy.open.and.returnValue(createDialogRefStub(true));
    catalogService.deleteCategory.and.resolveTo(categoriesFixture[1]);
    await component.deleteCategory(categoriesFixture[1], new Event('click'));
    expect(component.categories.some((c) => c._id === 'cat-2')).toBe(false);

    const activeEmpty: ContributionCategory = { ...categoriesFixture[0], items: [] };
    component.categories = [activeEmpty];
    catalogService.deleteCategory.and.rejectWith({ error: { message: 'Referenced' } });
    catalogService.updateCategory.and.resolveTo({ ...activeEmpty, active: false });
    await component.deleteCategory(activeEmpty, new Event('click'));
    snackBarActionSubject.next();
    await Promise.resolve();
    expect(catalogService.updateCategory).toHaveBeenCalledWith('cat-1', { active: false });
  });

  it('adds, edits, toggles, and deletes items including 400 deactivate fallback', async () => {
    const withNewItem: ContributionCategory = {
      ...categoriesFixture[0],
      items: [
        ...categoriesFixture[0].items,
        { _id: 'item-3', code: 'SOAP', name: 'Soap', order: 2, active: true },
      ],
    };
    dialogSpy.open.and.returnValue(createDialogRefStub({ name: 'Soap', order: 2 }));
    catalogService.addItem.and.resolveTo(withNewItem);
    await component.openAddItem(categoriesFixture[0]);
    expect(catalogService.addItem).toHaveBeenCalledWith('cat-1', {
      name: 'Soap',
      code: undefined,
      order: 2,
    });

    dialogSpy.open.and.returnValue(
      createDialogRefStub({ name: 'Hand Soap', order: 2, active: true })
    );
    catalogService.updateItem.and.resolveTo(withNewItem);
    await component.openEditItem(categoriesFixture[0], withNewItem.items[2]);
    expect(catalogService.updateItem).toHaveBeenCalledWith('cat-1', 'item-3', {
      name: 'Hand Soap',
      order: 2,
      active: true,
    });

    const toggleSource = { checked: false } as MatSlideToggle;
    dialogSpy.open.and.returnValue(createDialogRefStub(false));
    await component.toggleItemActive(
      categoriesFixture[0],
      categoriesFixture[0].items[0],
      { source: toggleSource, checked: false } as MatSlideToggleChange
    );
    expect(toggleSource.checked).toBe(true);
    expect(catalogService.toggleItemActive).not.toHaveBeenCalled();

    dialogSpy.open.and.returnValue(createDialogRefStub(true));
    catalogService.toggleItemActive.and.resolveTo({
      ...categoriesFixture[0],
      items: [
        { ...categoriesFixture[0].items[0], active: false },
        categoriesFixture[0].items[1],
      ],
    });
    await component.toggleItemActive(categoriesFixture[0], categoriesFixture[0].items[0]);
    expect(catalogService.toggleItemActive).toHaveBeenCalledWith('cat-1', 'item-1');

    catalogService.deleteItem.and.rejectWith({ error: { message: 'In use' } });
    await component.deleteItem(categoriesFixture[0], categoriesFixture[0].items[0]);
    snackBarActionSubject.next();
    await Promise.resolve();
    expect(catalogService.toggleItemActive).toHaveBeenCalledWith('cat-1', 'item-1');

    catalogService.deleteItem.and.resolveTo(categoriesFixture[0]);
    await component.deleteItem(categoriesFixture[0], categoriesFixture[0].items[1]);
    expect(catalogService.deleteItem).toHaveBeenCalledWith('cat-1', 'item-2');
  });
});
