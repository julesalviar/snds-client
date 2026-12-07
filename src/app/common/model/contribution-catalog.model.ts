export interface ContributionItem {
  _id: string;
  code: string;
  name: string;
  order: number;
  active: boolean;
}

export interface ContributionCategory {
  _id: string;
  code: string;
  name: string;
  order: number;
  active: boolean;
  items: ContributionItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateCategoryRequest {
  name: string;
  code?: string;
  order?: number;
}

export interface UpdateCategoryRequest {
  name?: string;
  order?: number;
  active?: boolean;
}

export interface CreateItemRequest {
  name: string;
  code?: string;
  order?: number;
}

export interface UpdateItemRequest {
  name?: string;
  order?: number;
  active?: boolean;
}

