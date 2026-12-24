import { Component, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { CalculatorTemplate } from '../../core/api/catalog.models';
import { templateFormulaTexts } from '../../core/api/formula-text';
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
              <span class="fold__name">{{ item.calculatorId }} - {{ item.calculatorName || 'Без названия' }}</span>
              <span class="fold__actions" (click)="$event.stopPropagation()">
                <pt-action-button kind="edit" (pressed)="rename.emit(item)" />
                <pt-action-button kind="delete" (pressed)="remove.emit(item)" />
              </span>
            </header>
            @if (open(item)) {
              <div class="fold__body">
                @for (formula of formulas(item); track $index) {
                  @if (formula.name) {
                    <div class="formula-name">{{ formula.name }}</div>
                  }
                  <pre class="formula">{{ formula.text }}</pre>
                } @empty { <p class="state">Строк нет</p> }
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
      display: flex;
      align-items: center;
      gap: var(--pt-space-2);
      cursor: pointer;
    }
    .fold__name { font-weight: var(--pt-weight-semibold); }
    .fold__actions { margin-left: auto; display: flex; align-items: center; }
    .fold__body {
      display: grid;
      gap: var(--pt-space-2);
      padding-top: var(--pt-space-3);
      border-top: 1px solid var(--pt-color-line);
    }
    .formula-name { font-weight: var(--pt-weight-semibold); }
    .formula { margin: 0; white-space: pre-wrap; word-break: break-word; font: inherit; }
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

  protected formulas(item: CalculatorTemplate): { name: string; text: string }[] {
    return templateFormulaTexts(item);
  }
}
