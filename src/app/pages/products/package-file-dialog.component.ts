import { Component, Inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LobFile, RefFileRenderType } from '../../core/api/catalog.models';

export interface PackageFileDialogData {
  lobFiles: LobFile[];
  renderTypes: RefFileRenderType[];
  existingKeys: Array<{ fileCode: string; fileNr: number }>;
}

export interface PackageFileDialogResult {
  fileCode: string;
  fileName: string;
  fileNr: number;
  fileRenderType: string;
  file: File | null;
}

@Component({
  selector: 'pt-package-file-dialog',
  imports: [
    FormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>Файл пакета</h2>
    <div mat-dialog-content class="body">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Тип ПФ (из LOB)</mat-label>
        <mat-select [(ngModel)]="fileCode" required (selectionChange)="onTypeChange()">
          @for (item of data.lobFiles; track item.fileCode) {
            <mat-option [value]="item.fileCode">{{ item.fileCode }} — {{ item.fileName }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Порядковый номер</mat-label>
        <input matInput type="number" min="1" [(ngModel)]="fileNr" required>
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Тип рендера</mat-label>
        <mat-select [(ngModel)]="fileRenderType" required>
          @for (item of data.renderTypes; track item.code) {
            <mat-option [value]="item.code">{{ item.code }} — {{ item.name }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <div class="file-row">
        <label class="file-label">Файл PDF (необязательно)</label>
        <input type="file" accept=".pdf,application/pdf" (change)="onFileSelected($event)" />
        @if (selectedFile) {
          <div class="file-name">{{ selectedFile.name }}</div>
        }
      </div>
    </div>
    <div mat-dialog-actions align="end">
      <button mat-stroked-button type="button" mat-dialog-close>Отмена</button>
      <button mat-flat-button color="primary" type="button" [disabled]="!isValid()" (click)="submit()">Добавить</button>
    </div>
  `,
  styles: `
    .body { display: grid; gap: 12px; min-width: min(440px, 80vw); padding-top: 8px; }
    mat-form-field { width: 100%; }
    .file-row { display: grid; gap: 6px; }
    .file-label { font-size: 12px; color: rgba(0, 0, 0, 0.6); }
    .file-name { font-size: 13px; }
  `,
})
export class PackageFileDialogComponent {
  protected fileCode = '';
  protected fileName = '';
  protected fileNr = 1;
  protected fileRenderType = 'FORM';
  protected selectedFile: File | null = null;

  constructor(
    private readonly ref: MatDialogRef<PackageFileDialogComponent, PackageFileDialogResult>,
    @Inject(MAT_DIALOG_DATA) protected readonly data: PackageFileDialogData,
  ) {
    if (data.lobFiles?.length === 1) {
      this.fileCode = data.lobFiles[0].fileCode;
      this.fileName = data.lobFiles[0].fileName || data.lobFiles[0].fileCode;
    }
    if (data.renderTypes?.length) {
      const form = data.renderTypes.find((item) => item.code === 'FORM');
      this.fileRenderType = form?.code || data.renderTypes[0].code;
    }
  }

  protected onTypeChange(): void {
    const match = this.data.lobFiles.find((item) => item.fileCode === this.fileCode);
    this.fileName = match?.fileName || this.fileCode;
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile = input.files?.[0] ?? null;
  }

  protected isValid(): boolean {
    if (!this.fileCode || !this.fileNr || this.fileNr < 1 || !this.fileRenderType) {
      return false;
    }
    const duplicate = (this.data.existingKeys || []).some(
      (item) => item.fileCode === this.fileCode && item.fileNr === this.fileNr,
    );
    return !duplicate;
  }

  protected submit(): void {
    if (!this.isValid()) {
      return;
    }
    this.ref.close({
      fileCode: this.fileCode,
      fileName: this.fileName || this.fileCode,
      fileNr: this.fileNr,
      fileRenderType: this.fileRenderType,
      file: this.selectedFile,
    });
  }
}
