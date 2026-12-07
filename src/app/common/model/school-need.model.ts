export interface SchoolNeedImage {
  id: string;
  category: string;
  originalUrl: string;
  thumbnailUrl: string;
}

export interface ProjectInfo {
  _id: string;
  schoolYear?: string | string[];
  title?: string;
  objectives?: string;
  pillars?: string;
  /** Included when API is called with `expandProjectId=true`. */
  apn?: string | number;
  responsiblePerson?: string;
  materialsNeeded?: string;
  totalBudget?: string;
  budgetSource?: string;
  status?: string;
  problemStatement?: string;
}

import { SchoolInfo } from './school.model';

export { SchoolInfo } from './school.model';

export interface SchoolNeed {
  _id?: string;
  code?: string;
  description?: string;
  /** Item name (display label; may be renamed). */
  specificContribution: string;
  /** Category name (display label; may be renamed). */
  contributionType: string,
  /** Stable catalog category code (identity). */
  contributionCategoryCode?: string | null;
  /** Stable catalog item code (identity). */
  contributionItemCode?: string | null;
  quantity: number;
  amount?: number;
  estimatedCost: number;
  studentBeneficiaries: number;
  personnelBeneficiaries: number;
  implementationStatus?: string;
  targetDate?: string;
  engaged?: boolean;
  unit: string;
  schoolYear?: string;
  createdAt?: string;
  updatedAt?: string;



  projectId: (ProjectInfo | string)[];
  schoolId: SchoolInfo | string;
  school?: SchoolInfo;
  project?: ProjectInfo;
  images: SchoolNeedImage[];
  checkedByDivisionAdmin?: boolean;

  engagements?: any[];
}
