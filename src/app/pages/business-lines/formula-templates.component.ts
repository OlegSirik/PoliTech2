import { Component, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { CalculatorTemplate } from '../../core/api/catalog.models';
import { ActionButtonComponent } from '../../shared/ui/action-button/action-button.component';

@Component({
  selector: 'pt-formula-templates',
  imports: [MatButtonModule, MatIconModule, ActionButtonComponent],
  template: `
    <section class="stack">
      <section class="panel pt-panel">
        <h2 class="section-title">Шаблоны формул</h2>
        <p class="state">Шаблон создаётся из сохранённого калькулятора пакета. Здесь его можно переименовать или удалить.</p>
      </section>
      @if (!lobCode()) {
        <p class="state">Укажите код линии бизнеса и сохраните её — шаблоны привязаны к коду.</p>
      } @else {
        @for (item of templates(); track item.calculatorId) {
          <article class="panel pt-panel">
            <header class="fold__head" (click)="toggle(item)">
              <button mat-icon-button type="button" [attr.aria-label]="open(item) ? 'Свернуть' : 'Развернуть'" (click)="$event.stopPropagation(); toggle(item)">
                <mat-icon>{{ open(item) ? 'expand_less' : 'expand_more' }}</mat-icon>
              </button>
              <span class="fold__name">{{ item.calculatorName || 'Без названия' }}</span>
              <span class="fold__code">{{ item.calculatorId }}</span>
              <span class="fold__actions" (click)="$event.stopPropagation()">
                <pt-action-button kind="edit" (pressed)="rename.emit(item)" />
                <pt-action-button kind="delete" (pressed)="remove.emit(item)" />
              </span>
            </header>
            @if (open(item)) {
              <div class="fold__body">
                <table>
                  <thead><tr><th class="nr">№</th><th>Строка формулы</th></tr></thead>
                  <tbody>
                    @for (line of lines(item); track $index) {
                      <tr>
                        <td class="nr">{{ line.lineNr }}</td>
                        <td class="text">{{ line.text }}</td>
                      </tr>
                    } @empty { <tr><td colspan="2" class="state">Строк нет</td></tr> }
                  </tbody>
                </table>
              </div>
            }
          </article>
        } @empty { <p class="state">Шаблонов нет</p> }
      }
    </section>
  `,
  styles: `
    .stack { display: grid; gap: var(--pt-space-3); }
    .section-title {
      margin: 0;
      font-size: var(--pt-font-xl);
      font-weight: var(--pt-weight-semibold);
      letter-spacing: var(--pt-tracking-tight);
      line-height: var(--pt-line-tight);
    }
    .panel { padding: var(--pt-space-4); display: grid; gap: var(--pt-space-3); }
    .fold__head {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto auto;
      align-items: center;
      gap: var(--pt-space-2);
      cursor: pointer;
    }
    .fold__name { font-weight: var(--pt-weight-semibold); }
    .fold__code { color: var(--pt-color-ink-soft); font-size: var(--pt-font-sm); text-align: right; }
    .fold__actions { display: flex; align-items: center; }
    .fold__body {
      display: grid;
      gap: var(--pt-space-3);
      padding-top: var(--pt-space-3);
      border-top: 1px solid var(--pt-color-line);
    }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 8px 12px; border-bottom: 1px solid var(--pt-color-line); text-align: left; vertical-align: top; }
    th { font-size: var(--pt-font-xs); letter-spacing: 0.04em; text-transform: uppercase; color: var(--pt-color-ink-soft); }
    .nr { width: 1%; white-space: nowrap; }
    .text { font-family: var(--pt-font-mono, monospace); white-space: pre-wrap; word-break: break-word; }
    .state { margin: 0; color: var(--pt-color-ink-soft); }
  `,
})
export class FormulaTemplatesComponent {
  private readonly opened = signal<ReadonlySet<number | undefined>>(new Set());

  readonly templates = input.required<CalculatorTemplate[]>();
  readonly lobCode = input('');

  readonly rename = output<CalculatorTemplate>();
  readonly remove = output<CalculatorTemplate>();

  protected open(item: CalculatorTemplate): boolean {
    return this.opened().has(item.calculatorId);
  }

  protected toggle(item: CalculatorTemplate): void {
    const next = new Set(this.opened());
    if (next.has(item.calculatorId)) {
      next.delete(item.calculatorId);
    } else {
      next.add(item.calculatorId);
    }
    this.opened.set(next);
  }

  protected lines(item: CalculatorTemplate): { lineNr?: number; text?: string }[] {
    return [...(item.lines ?? [])].sort((a, b) => (a.lineNr ?? 0) - (b.lineNr ?? 0));
  }
}
