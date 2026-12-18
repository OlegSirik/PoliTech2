import { Component, Inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

export type DialogOption = string | { value: string; label: string };

export interface DialogField {
  key: string;
  label: string;
  kind?: 'text' | 'number' | 'checkbox' | 'textarea' | 'select' | 'plain';
  options?: DialogOption[];
  /** Текст для kind plain. Значение поля при сохранении берётся из value, а не из этой подписи. */
  text?: string;
  hint?: string;
  maxlength?: number;
  disabled?: boolean;
  required?: boolean;
}

export interface FieldsDialogData {
  title: string;
  fields: DialogField[];
  value: Record<string, unknown>;
}

@Component({
  selector: 'pt-fields-dialog',
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <div mat-dialog-content class="fields">
      @for (field of data.fields; track field.key) {
        @if (field.kind === 'checkbox') {
          <mat-checkbox [ngModel]="model[field.key]" (ngModelChange)="setFieldValue(field, $event)">{{ field.label }}</mat-checkbox>
        } @else if (field.kind === 'plain') {
          <div class="plain">
            <span>{{ field.label }}</span>
            <b>{{ plainText(field) }}</b>
          </div>
        } @else {
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ field.label }}</mat-label>
            @if (field.kind === 'textarea') {
              <textarea matInput rows="3" [ngModel]="model[field.key]" (ngModelChange)="setFieldValue(field, $event)" [required]="field.required === true" [attr.maxlength]="field.maxlength || null" [readonly]="field.disabled"></textarea>
            } @else if (field.kind === 'select') {
              <mat-select [ngModel]="model[field.key]" (ngModelChange)="setFieldValue(field, $event)" [required]="field.required === true" [disabled]="field.disabled === true">
                @for (option of field.options ?? []; track optionValue(option)) {
                  <mat-option [value]="optionValue(option)">{{ optionLabel(option) }}</mat-option>
                }
              </mat-select>
            } @else {
              <input matInput [ngModel]="model[field.key]" (ngModelChange)="setFieldValue(field, $event)" [type]="field.kind === 'number' ? 'number' : 'text'" [required]="field.required === true" [attr.maxlength]="field.maxlength || null" [readonly]="field.disabled">
            }
            @if (field.hint) {
              <mat-hint>{{ field.hint }}</mat-hint>
            }
          </mat-form-field>
        }
      }
    </div>
    <div mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close()">Отмена</button>
      <button mat-flat-button color="primary" type="button" [disabled]="!ready()" (click)="save()">Сохранить</button>
    </div>
  `,
  styles: `
    .fields { display: grid; gap: 12px; min-width: min(440px, 80vw); padding-top: 8px; }
    mat-form-field { width: 100%; }
    .plain { display: grid; gap: 4px; }
    .plain span { font-size: 12px; color: var(--mat-sys-on-surface-variant); }
    .plain b { font-weight: 500; }
  `,
})
export class FieldsDialogComponent {
  protected readonly model: Record<string, string | number | boolean | null> = {};
  protected readonly ready = signal(false);

  constructor(
    @Inject(MAT_DIALOG_DATA) protected readonly data: FieldsDialogData,
    protected readonly ref: MatDialogRef<FieldsDialogComponent, Record<string, unknown>>,
  ) {
    for (const field of data.fields) {
      const current = data.value[field.key];
      if (field.kind === 'checkbox') {
        this.model[field.key] = !!current;
      } else if (field.kind === 'number') {
        const numeric = typeof current === 'number' ? current : current == null || current === '' ? NaN : Number(current);
        this.model[field.key] = Number.isFinite(numeric) ? numeric : null;
      } else {
        this.model[field.key] = current == null ? '' : String(current);
      }
    }
    this.ready.set(this.canSave());
  }

  protected optionValue(option: DialogOption): string {
    return typeof option === 'string' ? option : option.value;
  }

  protected optionLabel(option: DialogOption): string {
    return typeof option === 'string' ? option : option.label;
  }

  protected plainText(field: DialogField): string {
    if (field.text) {
      return field.text;
    }
    const value = this.model[field.key];
    return value == null ? '' : String(value);
  }

  protected setFieldValue(field: DialogField, value: unknown): void {
    if (field.kind === 'number') {
      if (value == null || value === '') {
        this.model[field.key] = null;
      } else {
        const numeric = typeof value === 'number' ? value : Number(value);
        this.model[field.key] = Number.isFinite(numeric) ? numeric : null;
      }
    } else if (field.kind === 'checkbox') {
      this.model[field.key] = !!value;
    } else {
      this.model[field.key] = value == null ? '' : String(value);
    }
    this.ready.set(this.canSave());
  }

  protected canSave(): boolean {
    return this.data.fields.every((field) => !field.required || this.fieldFilled(field));
  }

  protected save(): void {
    if (!this.canSave()) {
      return;
    }
    const result: Record<string, unknown> = { ...this.data.value };
    for (const field of this.data.fields) {
      const value = this.model[field.key];
      if (field.kind === 'number') {
        const numeric = typeof value === 'number' ? value : value == null || value === '' ? NaN : Number(value);
        result[field.key] = Number.isFinite(numeric) ? numeric : null;
      } else {
        result[field.key] = value;
      }
    }
    this.ref.close(result);
  }

  private fieldFilled(field: DialogField): boolean {
    const value = this.model[field.key];
    if (field.kind === 'number') {
      if (value == null || value === '') {
        return false;
      }
      // ngModel на type=number иногда отдаёт строку — считаем заполненным и число, и числовую строку
      return Number.isFinite(typeof value === 'number' ? value : Number(value));
    }
    if (field.kind === 'checkbox' || field.kind === 'plain') {
      return true;
    }
    return String(value ?? '').trim().length > 0;
  }
}
