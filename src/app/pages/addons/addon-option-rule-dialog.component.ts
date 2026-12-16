import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Rule, RulesService } from '../../core/api/rules.service';
import { LlmAssistResponse, RuleAssistService } from '../../core/api/rule-assist.service';
import { bffErrorMessage } from '../../core/bff/bff-error';

export interface AddonOptionRuleDialogData {
  optionName: string;
  optionCode: string;
  productName: string;
  productCode: string;
  productId: number;
  versionNo?: number | null;
  rule: Rule | null;
}

@Component({
  selector: 'pt-addon-option-rule-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Доступность доп продукта {{ data.optionName }} для {{ data.productName }}</h2>
    <div mat-dialog-content class="body">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Текст для LLM</mat-label>
        <textarea matInput rows="3" [(ngModel)]="llmText"></textarea>
      </mat-form-field>
      <div>
        <button mat-stroked-button type="button" [disabled]="asking() || !llmText.trim()" (click)="createRule()">
          {{ asking() ? 'Генерация…' : 'Создать правило' }}
        </button>
      </div>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Текст правила на CEL</mat-label>
        <textarea matInput rows="4" [(ngModel)]="expression"></textarea>
      </mat-form-field>
    </div>
    <div mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close(false)">Отмена</button>
      <button mat-flat-button color="primary" type="button" [disabled]="asking() || saving() || !expression.trim()" (click)="save()">
        {{ saving() ? 'Сохранение…' : 'Сохранить' }}
      </button>
    </div>
  `,
  styles: `
    .body { display: grid; gap: 12px; min-width: min(560px, 80vw); padding-top: 8px; }
    mat-form-field { width: 100%; }
  `,
})
export class AddonOptionRuleDialogComponent {
  private readonly assist = inject(RuleAssistService);
  private readonly rules = inject(RulesService);
  private readonly snack = inject(MatSnackBar);
  protected readonly data = inject<AddonOptionRuleDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<AddonOptionRuleDialogComponent, boolean>>(MatDialogRef);

  protected llmText = this.data.rule?.llmText ?? '';
  protected expression = this.data.rule?.expression ?? '';
  protected readonly asking = signal(false);
  protected readonly saving = signal(false);

  protected createRule(): void {
    const text = this.llmText.trim();
    if (!text || this.asking()) {
      return;
    }
    if (this.data.versionNo == null) {
      this.snack.open('У страхового продукта нет версии для LLM', 'Закрыть', { duration: 3500 });
      return;
    }
    this.asking.set(true);
    this.assist.assistProduct(this.data.productId, this.data.versionNo, text).subscribe({
      next: (response) => this.applyLlm(response),
      error: (error: unknown) => {
        this.asking.set(false);
        this.snack.open(bffErrorMessage(error, 'LLM не ответил'), 'Закрыть', { duration: 4000, panelClass: 'pt-snack-error' });
      },
    });
  }

  protected save(): void {
    const expression = this.expression.trim();
    if (!expression || this.saving()) {
      return;
    }
    const payload: Rule = {
      code: `${this.data.optionCode}-${this.data.productCode}`,
      name: `Option:${this.data.optionName}`,
      scopeType: 'PRODUCT',
      scopeCode: this.data.productCode,
      ruleType: 'POLICY_OPTION',
      expression,
      expressionLanguage: 'CEL',
      llmText: this.llmText,
      message: 'Опция недоступна',
      recordStatus: 'ACTIVE',
      priority: this.data.rule?.priority ?? 100,
    };
    this.saving.set(true);
    const request = this.data.rule?.id != null
      ? this.rules.update(this.data.rule.id, payload)
      : this.rules.create(payload);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.snack.open('Правило сохранено', 'Закрыть', { duration: 2000, panelClass: 'pt-snack-success' });
        this.ref.close(true);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.snack.open(bffErrorMessage(error, 'Не удалось сохранить правило'), 'Закрыть', { duration: 4000, panelClass: 'pt-snack-error' });
      },
    });
  }

  private applyLlm(response: LlmAssistResponse): void {
    this.asking.set(false);
    if (!response.success) {
      this.snack.open(response.errors?.join('; ') || 'LLM вернул ошибку', 'Закрыть', { duration: 4000, panelClass: 'pt-snack-error' });
      return;
    }
    if (!response.result?.condition) {
      this.snack.open('В ответе нет CEL-выражения', 'Закрыть', { duration: 3000 });
      return;
    }
    this.expression = response.result.condition;
    this.snack.open('CEL-выражение подставлено', 'Закрыть', { duration: 2000 });
  }
}
