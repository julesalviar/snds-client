import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { API_ENDPOINT } from '../api-endpoints';
import { ContributionCategory } from '../model/contribution-catalog.model';
import { ContributionCatalogService } from './contribution-catalog.service';
import { HttpService } from './http.service';

describe('ContributionCatalogService', () => {
  let service: ContributionCatalogService;
  let http: jasmine.SpyObj<HttpService>;

  const sampleCategory: ContributionCategory = {
    _id: 'cat-1',
    code: 'DIGITAL_TOOLS',
    name: 'DIGITAL TOOLS',
    order: 0,
    active: true,
    items: [
      {
        _id: 'item-1',
        code: 'TABLET_PC',
        name: 'Tablet PC',
        order: 0,
        active: true,
      },
    ],
  };

  beforeEach(() => {
    http = jasmine.createSpyObj('HttpService', ['get', 'post', 'put', 'patch', 'delete']);
    http.get.and.returnValue(of([sampleCategory]));
    http.post.and.returnValue(of(sampleCategory));
    http.put.and.returnValue(of(sampleCategory));
    http.patch.and.returnValue(of(sampleCategory));
    http.delete.and.returnValue(of(sampleCategory));

    TestBed.configureTestingModule({
      providers: [
        ContributionCatalogService,
        { provide: HttpService, useValue: http },
      ],
    });
    service = TestBed.inject(ContributionCatalogService);
  });

  it('fetches categories with includeInactive query param', async () => {
    const result = await service.getCategories(false);

    expect(http.get).toHaveBeenCalledWith(
      `${API_ENDPOINT.contributionCategories}?includeInactive=false`
    );
    expect(result).toEqual([sampleCategory]);
  });

  it('creates a category', async () => {
    await service.createCategory({ name: 'Digital Tools', order: 1 });

    expect(http.post).toHaveBeenCalledWith(API_ENDPOINT.contributionCategories, {
      name: 'Digital Tools',
      order: 1,
    });
  });

  it('updates a category by id', async () => {
    await service.updateCategory('cat-1', { name: 'Updated', active: false });

    expect(http.put).toHaveBeenCalledWith(
      `${API_ENDPOINT.contributionCategories}/cat-1`,
      { name: 'Updated', active: false }
    );
  });

  it('deletes a category by id', async () => {
    await service.deleteCategory('cat-1');

    expect(http.delete).toHaveBeenCalledWith(
      `${API_ENDPOINT.contributionCategories}/cat-1`
    );
  });

  it('adds an item under a category', async () => {
    await service.addItem('cat-1', { name: 'Laptop', order: 2 });

    expect(http.post).toHaveBeenCalledWith(
      `${API_ENDPOINT.contributionCategories}/cat-1/items`,
      { name: 'Laptop', order: 2 }
    );
  });

  it('updates an item under a category', async () => {
    await service.updateItem('cat-1', 'item-1', { name: 'Android Tablet', order: 1 });

    expect(http.put).toHaveBeenCalledWith(
      `${API_ENDPOINT.contributionCategories}/cat-1/items/item-1`,
      { name: 'Android Tablet', order: 1 }
    );
  });

  it('toggles an item active status', async () => {
    await service.toggleItemActive('cat-1', 'item-1');

    expect(http.patch).toHaveBeenCalledWith(
      `${API_ENDPOINT.contributionCategories}/cat-1/items/item-1/toggle`,
      {}
    );
  });

  it('deletes an item under a category', async () => {
    await service.deleteItem('cat-1', 'item-1');

    expect(http.delete).toHaveBeenCalledWith(
      `${API_ENDPOINT.contributionCategories}/cat-1/items/item-1`
    );
  });
});

