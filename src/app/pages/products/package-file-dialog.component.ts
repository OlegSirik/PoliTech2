import { Component, Inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LobFile, PackageFile, RefFileRenderType } from '../../core/api/catalog.models';

export interface PackageFileDialogData {
  lobFiles: LobFile[];
  renderTypes: RefFileRenderType[];
  existingKeys: Array<{ fileCode: string; fileNr: number }>;
  /** Задан — диалог правит существующую строку, PDF не обязателен. */
  file?: PackageFile;
}

export interface PackageFileDialogResult {
  fileCode: string;
  fileName: string;
  fileNr: number;
  fileRenderType: string;
  page: string;
  width: number | null;
  coor_x: number | null;
  coor_y: number | null;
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
    <h2 mat-dialog-title>{{ editing ? 'Редактировать файл' : 'Файл пакета' }}</h2>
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
        } @else if (editing && currentFileName) {
          <div class="file-name">{{ currentFileName }}</div>
        }
      </div>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Расположение печати</mat-label>
        <mat-select [(ngModel)]="page" required>
          @for (item of stampPages; track item.code) {
            <mat-option [value]="item.code">{{ item.code }} — {{ item.label }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Размер</mat-label>
        <input matInput type="number" step="1" [(ngModel)]="width">
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>X</mat-label>
        <input matInput type="number" step="1" [(ngModel)]="coorX">
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Y</mat-label>
        <input matInput type="number" step="1" [(ngModel)]="coorY">
      </mat-form-field>
    </div>
    <div mat-dialog-actions align="end">
      <button mat-stroked-button type="button" mat-dialog-close>Отмена</button>
      <button mat-flat-button color="primary" type="button" [disabled]="!isValid()" (click)="submit()">{{ editing ? 'Сохранить' : 'Добавить' }}</button>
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
  protected readonly stampPages = [
    { code: 'NONE', label: 'Нет' },
    { code: 'FIRST', label: 'Первая страница' },
    { code: 'LAST', label: 'Последняя страница' },
    { code: 'ALL', label: 'На каждой странице' },
  ];
  protected fileCode = '';
  protected fileName = '';
  protected fileNr = 1;
  protected fileRenderType = 'FORM';
  protected page = 'NONE';
  protected width: number | null = null;
  protected coorX: number | null = null;
  protected coorY: number | null = null;
  protected selectedFile: File | null = null;
  protected currentFileName = '';
  protected readonly editing: boolean;

  constructor(
    private readonly ref: MatDialogRef<PackageFileDialogComponent, PackageFileDialogResult>,
    @Inject(MAT_DIALOG_DATA) protected readonly data: PackageFileDialogData,
  ) {
    this.editing = !!data.file;
    if (data.file) {
      this.fileCode = data.file.fileCode;
      this.fileName = data.file.fileName;
      this.currentFileName = data.file.fileName;
      this.fileNr = data.file.fileNr ?? 1;
      this.fileRenderType = data.file.fileRenderType || 'FORM';
      this.page = this.stampPage(data.file.page);
      this.width = this.wholeNumber(data.file.width);
      this.coorX = this.wholeNumber(data.file.coor_x);
      this.coorY = this.wholeNumber(data.file.coor_y);
      return;
    }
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
    const fileNr = Number(this.fileNr);
    if (!this.fileCode || !Number.isFinite(fileNr) || fileNr < 1 || !this.fileRenderType) {
      return false;
    }
    const duplicate = (this.data.existingKeys || []).some(
      (item) => item.fileCode === this.fileCode && item.fileNr === fileNr,
    );
    return !duplicate;
  }

  protected submit(): void {
    if (!this.isValid()) {
      return;
    }
    const fileNr = Number(this.fileNr);
    this.ref.close({
      fileCode: this.fileCode,
      fileName: this.fileName || this.fileCode,
      fileNr,
      fileRenderType: this.fileRenderType,
      page: this.stampPage(this.page),
      width: this.wholeNumber(this.width),
      coor_x: this.wholeNumber(this.coorX),
      coor_y: this.wholeNumber(this.coorY),
      file: this.selectedFile,
    });
  }

  /** NONE, если код печати не задан или неизвестен. */
  private stampPage(value: string | null | undefined): string {
    return this.stampPages.some((item) => item.code === value) ? value! : 'NONE';
  }

  /** Целое число или null. Дробная часть отбрасывается, пустое поле очищает значение. */
  private wholeNumber(value: unknown): number | null {
    if (value == null || value === '') {
      return null;
    }
    const numeric = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(numeric) ? Math.trunc(numeric) : null;
  }
}
