import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TariffTable } from './tariff-table.model';

@Component({
  selector: 'pt-tariff-import-dialog',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>Импорт тарифной таблицы</h2>
    <mat-dialog-content>
      @if (data.tables.length === 0) {
        <p class="state">В линии бизнеса нет тарифных таблиц</p>
      } @else {
        <ul class="list">
          @for (item of data.tables; track item.varCode || $index) {
            <li>
              <button type="button" class="row" (click)="choose(item)">
                <span class="name">{{ item.varName || 'Без названия' }}</span>
                <span class="code">{{ item.varCode }}</span>
                @if (already(item)) {
                  <span class="note">Уже в калькуляторе</span>
                }
              </button>
            </li>
          }
        </ul>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" mat-dialog-close>Отмена</button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content { min-width: min(480px, 80vw); }
    .state { margin: 0; color: var(--pt-color-ink-soft); }
    .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
    .row {
      width: 100%;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      gap: 12px;
      align-items: center;
      padding: 10px 12px;
      border: 1px solid var(--pt-color-line);
      border-radius: var(--pt-radius-sm);
      background: transparent;
      color: inherit;
      text-align: left;
      cursor: pointer;
      font: inherit;
    }
    .name { font-weight: var(--pt-weight-medium); }
    .code { color: var(--pt-color-ink-soft); font-size: var(--pt-font-sm); }
    .note { color: var(--pt-color-ink-soft); font-size: var(--pt-font-xs); }
  `,
})
export class TariffImportDialogComponent {
  private readonly dialogRef = inject<MatDialogRef<TariffImportDialogComponent, TariffTable>>(MatDialogRef);
  protected readonly data = inject<{ tables: TariffTable[]; existingCodes: string[] }>(MAT_DIALOG_DATA);

  protected already(item: TariffTable): boolean {
    const code = (item.varCode ?? '').trim();
    return !!code && this.data.existingCodes.includes(code);
  }

  protected choose(item: TariffTable): void {
    if (this.already(item)) {
      return;
    }
    this.dialogRef.close(item);
  }
}
