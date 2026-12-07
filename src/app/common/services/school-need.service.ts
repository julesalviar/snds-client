import {Injectable} from "@angular/core";
import {HttpService} from "./http.service";
import {catchError, map, Observable} from "rxjs";
import {API_ENDPOINT} from "../api-endpoints";
import {SchoolNeed} from "../model/school-need.model";
import {ReferenceDataService} from "./reference-data.service";
import {ContributionTreeNode, findContribution} from "../utils/contribution-tree.util";

/** School-need list filter: catalog codes (preferred) or a legacy item name. */
export interface SchoolNeedContributionFilter {
  categoryCode?: string | null;
  itemCode?: string | null;
  name?: string | null;
}

@Injectable({ providedIn: 'root' })
export class SchoolNeedService {
  constructor(
    private readonly httpService: HttpService,
    private readonly referenceDataService: ReferenceDataService,
  ) {
  }

  /**
   * Attach the stable catalog codes for the selected type/specific names, looked up in
   * the same contribution tree the forms' dropdowns come from. Codes survive catalog
   * renames; the server refreshes the names from them.
   */
  private withContributionCodes<T extends Record<string, unknown>>(payload: T): T {
    if (!payload?.['specificContribution']) return payload;
    const tree = this.referenceDataService.get<ContributionTreeNode[]>('contributionTree');
    const match = findContribution(tree, {
      categoryName: payload['contributionType'] as string | undefined,
      itemName: payload['specificContribution'] as string,
    });
    const { contributionCategoryCode, contributionItemCode, ...rest } = payload;
    if (!match?.itemCode) {
      // Never send codes copied from another need (e.g. duplicate) that no longer
      // match the selected names; let the server resolve by name.
      return rest as T;
    }
    return {
      ...rest,
      contributionCategoryCode: match.categoryCode,
      contributionItemCode: match.itemCode,
    } as unknown as T;
  }

  getSchoolNeeds(
    page: number,
    limit: number,
    schoolYear?: string,
    contribution?: string | SchoolNeedContributionFilter,
    schoolId?: string,
    withEngagements?: boolean,
    expandProjectId?: boolean,
    targetDateFrom?: string,
    targetDateTo?: string,
    /** Backend omits school-year filter when `implementationDate`. */
    filterBy?: 'schoolYear' | 'implementationDate',
  ): Observable<any> {
    let url = `${API_ENDPOINT.schoolNeed}?page=${page}&limit=${limit}`;

    if (schoolYear) {
      url += `&schoolYear=${schoolYear}`;
    }

    const filter: SchoolNeedContributionFilter | undefined =
      typeof contribution === 'string' ? { name: contribution } : contribution;
    if (filter?.itemCode) {
      if (filter.categoryCode) {
        url += `&contributionCategoryCode=${encodeURIComponent(filter.categoryCode)}`;
      }
      url += `&contributionItemCode=${encodeURIComponent(filter.itemCode)}`;
    } else if (filter?.name) {
      url += `&specificContribution=${encodeURIComponent(filter.name)}`;
    }

    if (schoolId) {
      url += `&schoolId=${schoolId}`;
    }

    if (withEngagements) {
      url += `&withEngagements=true`;
    }

    if (expandProjectId) {
      url += `&expandProjectId=true`;
    }

    if (targetDateFrom) {
      url += `&targetDateFrom=${encodeURIComponent(targetDateFrom)}`;
    }

    if (targetDateTo) {
      url += `&targetDateTo=${encodeURIComponent(targetDateTo)}`;
    }

    if (filterBy === 'implementationDate') {
      url += `&filterBy=implementationDate`;
    }

    return this.httpService.get<any>(url).pipe(
      catchError(this.httpService.handleError)
    )
  }

  createSchoolNeed(payload: SchoolNeed): Observable<any> {
    const {
      _id,
      code,
      createdAt,
      updatedAt,
      engagements,
      school,
      project,
      implementationStatus,
      engaged,
      amount,
      ...createPayload
    } = payload as SchoolNeed & Record<string, unknown>;

    return this.httpService.post(API_ENDPOINT.schoolNeed, this.withContributionCodes(createPayload)).pipe(
      catchError(this.httpService.handleError)
    );
  }

  getSchoolNeedByCode(code: string, expandProjectId = false): Observable<SchoolNeed> {
    const query = expandProjectId ? '?expandProjectId=true' : '';
    return this.httpService.get<any>(`${API_ENDPOINT.schoolNeed}/${code}${query}`).pipe(
      map((response: any) => response.data),
      catchError(this.httpService.handleError)
    );
  }

  updateSchoolNeed(id: string, payload: SchoolNeed): Observable<any> {
    const {
      _id,
      code,
      createdAt,
      updatedAt,
      engagements,
      school,
      project,
      implementationStatus,
      engaged,
      amount,
      ...updatePayload
    } = payload as SchoolNeed & Record<string, unknown>;

    return this.httpService.put(`${API_ENDPOINT.schoolNeed}/${id}`, this.withContributionCodes(updatePayload)).pipe(
      catchError(this.httpService.handleError)
    );
  }

  engageSchoolNeed(engagementData: any): Observable<any> {
    return this.httpService.post(`${API_ENDPOINT.engagements}`, engagementData).pipe(
      catchError(this.httpService.handleError)
    );
  }

  deleteSchoolNeed(code?: string): Observable<any> {
    if (!code) {
      throw new Error('School need code is required for deletion.');
    }

    return this.httpService.delete(`${API_ENDPOINT.schoolNeed}/${code}`).pipe(
      catchError(this.httpService.handleError)
    );
  }
}
