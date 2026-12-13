import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LobExtensionAttributeRequest } from '../../core/api/catalog.models';

export interface ExtensionAttrDialogData {
  parent: LobExtensionAttributeRequest['parent'];
  parentLabel: string;
}

const CODE_PATTERN = /^[a-z][a-zA-Z0-9]*$/;

@Component({
  selector: 'pt-extension-attr-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>Новый параметр — {{ data.parentLabel }}</h2>
    <div mat-dialog-content class="body">
      <mat-form-field appearance="outline">
        <mat-label>Код (camelCase)</mat-label>
        <input matInput [(ngModel)]="code" autocomplete="off">
        <mat-hint>латиница и цифры, первый символ lowercase</mat-hint>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Название</mat-label>
        <input matInput [(ngModel)]="varName">
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Тип данных</mat-label>
        <mat-select [(ngModel)]="varDataType">
          <mat-option value="STRING">STRING</mat-option>
          <mat-option value="NUMBER">NUMBER</mat-option>
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Формат</mat-label>
        <input matInput [(ngModel)]="format" maxlength="100">
        <mat-hint>&#64;email или регулярное выражение</mat-hint>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Пример</mat-label>
        <input matInput [(ngModel)]="example" maxlength="100">
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Список (varList)</mat-label>
        <input matInput [(ngModel)]="varList">
      </mat-form-field>
    </div>
    <div mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close()">Отмена</button>
      <button mat-flat-button color="primary" type="button" [disabled]="!isValid()" (click)="save()">Добавить</button>
    </div>
  `,
  styles: `
    .body { display: flex; flex-direction: column; gap: 4px; min-width: 360px; padding-top: 8px; }
    mat-form-field { width: 100%; }
  `,
})
export class ExtensionAttrDialogComponent {
  protected readonly data = inject<ExtensionAttrDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<ExtensionAttrDialogComponent, LobExtensionAttributeRequest>>(MatDialogRef);

  protected code = '';
  protected varName = '';
  protected varDataType: LobExtensionAttributeRequest['varDataType'] = 'STRING';
  protected format = '';
  protected example = '';
  protected varList = '';

  protected isValid(): boolean {
    return CODE_PATTERN.test(this.code.trim()) && this.varName.trim().length > 0;
  }

  protected save(): void {
    if (!this.isValid()) {
      return;
    }
    this.ref.close({
      parent: this.data.parent,
      code: this.code.trim(),
      varName: this.varName.trim(),
      varDataType: this.varDataType,
      varList: this.varList.trim() || null,
      format: this.format.trim() || null,
      example: this.example.trim() || null,
    });
  }
}
