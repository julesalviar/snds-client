import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {MatFormField, MatLabel} from '@angular/material/form-field';
import {MatSelectModule} from '@angular/material/select';
import {MatSnackBar} from '@angular/material/snack-bar';
import {OfficeService} from '../../../common/services/office.service';
import {Office} from '../../../common/model/office.model';
import {ALL_FILTER_VALUE} from '../../../common/utils/report-generator.util';
import {getHttpErrorMessage} from '../../../common/utils/http-error-message.util';
import {REPORTS_SNACKBAR_DURATION_MS, REPORTS_TEXT} from '../../reports.constants';

/** Office filter. Sends the office id; the empty value means every office. */
@Component({
  selector: 'app-office-select',
  imports: [CommonModule, ReactiveFormsModule, MatFormField, MatLabel, MatSelectModule],
  template: `
    <mat-form-field appearance="outline">
      <mat-label>{{ label || text.officeLabel }}</mat-label>
      <mat-select [formControl]="control" data-testid="office-select">
        <mat-option [value]="allValue">{{ text.allOffices }}</mat-option>
        <mat-option *ngFor="let office of offices" [value]="office._id">
          {{ office.name }}
        </mat-option>
      </mat-select>
    </mat-form-field>
  `
})
export class OfficeSelectComponent implements OnInit {
  @Input() control!: FormControl;
  @Input() label?: string;
  /** Office id → name, for the filter summary. */
  @Output() readonly officeNames = new EventEmitter<Record<string, string>>();

  readonly text = REPORTS_TEXT;
  readonly allValue = ALL_FILTER_VALUE;
  offices: Office[] = [];

  constructor(
    private readonly officeService: OfficeService,
    private readonly snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.officeService.getOffices({page: 1, limit: 1000}).subscribe({
      next: ({data}) => {
        this.offices = [...data].sort((a, b) => a.name.localeCompare(b.name));
        this.officeNames.emit(Object.fromEntries(this.offices.map((o) => [o._id, o.name])));
      },
      error: (error) => {
        this.snackBar.open(
          getHttpErrorMessage(error, REPORTS_TEXT.loadOfficesError),
          REPORTS_TEXT.snackbarDismiss,
          {duration: REPORTS_SNACKBAR_DURATION_MS},
        );
      },
    });
  }
}
