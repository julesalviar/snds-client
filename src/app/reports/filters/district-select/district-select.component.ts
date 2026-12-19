import {Component, Input, OnInit} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {MatFormField, MatLabel} from '@angular/material/form-field';
import {MatSelectModule} from '@angular/material/select';
import {InternalReferenceDataService} from '../../../common/services/internal-reference-data.service';
import {ALL_FILTER_VALUE} from '../../../common/utils/report-generator.util';
import {REPORTS_TEXT} from '../../reports.constants';

/** Districts/clusters filter. The empty value means every district or cluster. */
@Component({
  selector: 'app-district-select',
  imports: [CommonModule, ReactiveFormsModule, MatFormField, MatLabel, MatSelectModule],
  template: `
    <mat-form-field appearance="outline">
      <mat-label>{{ label || text.districtLabel }}</mat-label>
      <mat-select [formControl]="control" data-testid="district-select">
        <mat-option [value]="allValue">{{ text.allDistricts }}</mat-option>
        <mat-option *ngFor="let district of districts" [value]="district">
          {{ district }}
        </mat-option>
      </mat-select>
    </mat-form-field>
  `
})
export class DistrictSelectComponent implements OnInit {
  @Input() control!: FormControl;
  @Input() label?: string;

  readonly text = REPORTS_TEXT;
  readonly allValue = ALL_FILTER_VALUE;
  districts: string[] = [];

  constructor(private readonly internalReferenceDataService: InternalReferenceDataService) {}

  async ngOnInit(): Promise<void> {
    try {
      await this.internalReferenceDataService.initialize();
      this.districts = this.internalReferenceDataService.getClusters();
    } catch {
      // Keep "All Districts/Clusters" usable when the list can't be loaded.
      this.districts = [];
    }
  }
}
