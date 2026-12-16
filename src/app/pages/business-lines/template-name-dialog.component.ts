import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

@Component({
  selector: 'pt-template-name-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Название шаблона</h2>
    <mat-dialog-content>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Название</mat-label>
        <input matInput [(ngModel)]="name" maxlength="255" />
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" mat-dialog-close>Отмена</button>
      <button mat-flat-button color="primary" type="button" [disabled]="!name.trim()" (click)="save()">Сохранить</button>
    </mat-dialog-actions>
  `,
  styles: `mat-form-field { width: 100%; } mat-dialog-content { min-width: min(420px, 80vw); padding-top: 8px; }`,
})
export class TemplateNameDialogComponent {
  private readonly dialogRef = inject<MatDialogRef<TemplateNameDialogComponent, string>>(MatDialogRef);
  private readonly data = inject<{ templateName: string }>(MAT_DIALOG_DATA);

  protected name = this.data.templateName ?? '';

  protected save(): void {
    const name = this.name.trim();
    if (!name) {
      return;
    }
    this.dialogRef.close(name);
  }
}
