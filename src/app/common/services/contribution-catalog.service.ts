import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_ENDPOINT } from '../api-endpoints';
import {
  ContributionCategory,
  CreateCategoryRequest,
  CreateItemRequest,
  UpdateCategoryRequest,
  UpdateItemRequest,
} from '../model/contribution-catalog.model';
import { HttpService } from './http.service';

@Injectable({
  providedIn: 'root',
})
export class ContributionCatalogService {
  private readonly baseUrl = API_ENDPOINT.contributionCategories;

  constructor(private readonly http: HttpService) {}

  /** Fetch all contribution categories with nested items. */
  getCategories(includeInactive = true): Promise<ContributionCategory[]> {
    const url = `${this.baseUrl}?includeInactive=${includeInactive}`;
    return firstValueFrom(this.http.get<ContributionCategory[]>(url));
  }

  /** Create a new top-level contribution category. */
  createCategory(payload: CreateCategoryRequest): Promise<ContributionCategory> {
    return firstValueFrom(this.http.post<ContributionCategory>(this.baseUrl, payload));
  }

  /** Update an existing category by _id or code. */
  updateCategory(id: string, payload: UpdateCategoryRequest): Promise<ContributionCategory> {
    return firstValueFrom(
      this.http.put<ContributionCategory>(`${this.baseUrl}/${encodeURIComponent(id)}`, payload)
    );
  }

  /** Delete an empty, unreferenced category by _id or code. */
  deleteCategory(id: string): Promise<ContributionCategory> {
    return firstValueFrom(
      this.http.delete<ContributionCategory>(`${this.baseUrl}/${encodeURIComponent(id)}`)
    );
  }

  /** Add a child item under a category. */
  addItem(categoryId: string, payload: CreateItemRequest): Promise<ContributionCategory> {
    return firstValueFrom(
      this.http.post<ContributionCategory>(
        `${this.baseUrl}/${encodeURIComponent(categoryId)}/items`,
        payload
      )
    );
  }

  /** Update a child item under a category. */
  updateItem(
    categoryId: string,
    itemId: string,
    payload: UpdateItemRequest
  ): Promise<ContributionCategory> {
    return firstValueFrom(
      this.http.put<ContributionCategory>(
        `${this.baseUrl}/${encodeURIComponent(categoryId)}/items/${encodeURIComponent(itemId)}`,
        payload
      )
    );
  }

  /** Toggle active state of a child item. */
  toggleItemActive(categoryId: string, itemId: string): Promise<ContributionCategory> {
    return firstValueFrom(
      this.http.patch<ContributionCategory>(
        `${this.baseUrl}/${encodeURIComponent(categoryId)}/items/${encodeURIComponent(itemId)}/toggle`,
        {}
      )
    );
  }

  /** Delete an unreferenced child item from a category. */
  deleteItem(categoryId: string, itemId: string): Promise<ContributionCategory> {
    return firstValueFrom(
      this.http.delete<ContributionCategory>(
        `${this.baseUrl}/${encodeURIComponent(categoryId)}/items/${encodeURIComponent(itemId)}`
      )
    );
  }
}

