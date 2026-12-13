import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LobFile, RefFileType } from '../../core/api/catalog.models';

export interface LobFileDialogData {
  file?: LobFile | null;
  fileTypes: RefFileType[];
}

const CODE_PATTERN = /^[a-z0-9_]{1,30}$/;

@Component({
  selector: 'pt-lob-file-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ isEdit ? 'Редактировать файл' : 'Добавить файл' }}</h2>
    <div mat-dialog-content class="body">
      <mat-form-field appearance="outline">
        <mat-label>Тип файла</mat-label>
        <mat-select [(ngModel)]="selectedType" (ngModelChange)="onTypeChange($event)" [disabled]="isEdit">
          @for (type of data.fileTypes; track type.code) {
            <mat-option [value]="type.code">{{ type.code }} — {{ type.name }}</mat-option>
          }
          <mat-option value="manual">Ввести вручную</mat-option>
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Код типа файла</mat-label>
        <input matInput [(ngModel)]="fileCode" [readonly]="codeReadonly" maxlength="30" (ngModelChange)="onCodeChange($event)">
        @if (hasUpperCase) {
          <mat-hint class="warn">Код должен содержать только строчные буквы</mat-hint>
        }
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Название типа файла</mat-label>
        <input matInput [(ngModel)]="fileName" maxlength="100">
      </mat-form-field>
    </div>
    <div mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close()">Отмена</button>
      <button mat-flat-button color="primary" type="button" [disabled]="!isValid()" (click)="save()">Сохранить</button>
    </div>
  `,
  styles: `
    .body { display: flex; flex-direction: column; gap: 4px; min-width: min(420px, 80vw); padding-top: 8px; }
    mat-form-field { width: 100%; }
    .warn { color: var(--pt-color-danger, #b42318); }
  `,
})
export class LobFileDialogComponent {
  protected readonly data = inject<LobFileDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<LobFileDialogComponent, LobFile>>(MatDialogRef);

  protected readonly isEdit = !!this.data.file;
  protected fileCode = (this.data.file?.fileCode ?? '').toLowerCase();
  protected fileName = this.data.file?.fileName ?? '';
  protected selectedType = '';
  protected hasUpperCase = false;

  constructor() {
    const known = this.data.fileTypes.find((type) => type.code === this.fileCode);
    if (known) {
      this.selectedType = known.code;
    } else if (!this.isEdit && !this.fileCode && this.data.fileTypes.length > 0) {
      this.selectedType = this.data.fileTypes[0].code;
      this.applyType(this.selectedType);
    } else {
      this.selectedType = 'manual';
    }
  }

  protected get codeReadonly(): boolean {
    return this.isEdit || this.selectedType !== 'manual';
  }

  protected onTypeChange(code: string): void {
    this.selectedType = code || 'manual';
    if (this.selectedType === 'manual') {
      this.fileCode = '';
      this.fileName = '';
      this.hasUpperCase = false;
      return;
    }
    this.applyType(this.selectedType);
  }

  protected onCodeChange(value: string): void {
    const lower = (value ?? '').toLowerCase();
    this.hasUpperCase = value !== lower;
    this.fileCode = lower;
  }

  protected isValid(): boolean {
    return CODE_PATTERN.test(this.fileCode) && this.fileName.trim().length > 0 && this.fileName.trim().length <= 100;
  }

  protected save(): void {
    if (!this.isValid()) {
      return;
    }
    this.ref.close({
      fileCode: this.fileCode,
      fileName: this.fileName.trim(),
    });
  }

  private applyType(code: string): void {
    const type = this.data.fileTypes.find((item) => item.code === code);
    if (!type) {
      return;
    }
    this.fileCode = type.code;
    this.fileName = type.name;
    this.hasUpperCase = false;
  }
}
