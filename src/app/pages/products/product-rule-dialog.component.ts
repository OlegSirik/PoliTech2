import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ProductCelRule } from '../../core/api/catalog.models';
import { LlmAssistResponse, ProductListItem, RuleAssistService } from '../../core/api/rule-assist.service';
import { Rule, RuleScopeType, RuleType, RulesService } from '../../core/api/rules.service';
import { bffErrorMessage } from '../../core/bff/bff-error';

export interface ProductRuleDialogData {
  rule: ProductCelRule;
  productId?: number;
  productCode: string;
  versionNo: number;
}

@Component({
  selector: 'pt-product-rule-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ isNew ? 'Добавить правило' : 'Редактировать правило' }}</h2>
    <div mat-dialog-content class="body">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Область (scope)</mat-label>
        <mat-select [(ngModel)]="model.scopeType" disabled>
          @for (scope of scopeTypes; track scope) {
            <mat-option [value]="scope">{{ scope }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Scope code</mat-label>
        <input matInput [(ngModel)]="model.scopeCode" readonly placeholder="продукт / продукт/пакет / LOB / tenant / client_id">
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Код</mat-label>
        <input matInput [(ngModel)]="model.code" [readonly]="!isNew">
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Название</mat-label>
        <input matInput [(ngModel)]="model.name">
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Тип правила</mat-label>
        <mat-select [(ngModel)]="model.ruleType" disabled>
          @for (type of ruleTypes; track type) {
            <mat-option [value]="type">{{ type }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Приоритет</mat-label>
        <input matInput type="number" [(ngModel)]="model.priority">
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Текст правила</mat-label>
        <textarea matInput rows="2" [(ngModel)]="model.llmText" placeholder="Опишите правило на естественном языке"></textarea>
      </mat-form-field>
      @if (!llmReady()) {
        <p class="hint">LLM не настроен или отключён. Выражение можно ввести вручную.</p>
      }
      <div>
        <button mat-stroked-button type="button" [disabled]="!canAsk()" (click)="askLlm()">
          {{ asking() ? 'Генерация…' : 'Создать правило' }}
        </button>
      </div>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>CEL-выражение (true = OK)</mat-label>
        <textarea matInput rows="3" [(ngModel)]="model.expression"></textarea>
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Сообщение при нарушении</mat-label>
        <input matInput [(ngModel)]="model.message">
      </mat-form-field>
    </div>
    <div mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close()">Отмена</button>
      <button mat-flat-button color="primary" type="button" [disabled]="asking() || saving() || !valid()" (click)="save()">
        {{ saving() ? 'Сохранение…' : 'Сохранить' }}
      </button>
    </div>
  `,
  styles: `
    .body { display: grid; gap: 12px; min-width: min(560px, 80vw); padding-top: 8px; }
    mat-form-field { width: 100%; }
    .hint { margin: 0; color: var(--mat-sys-on-surface-variant); font-size: 13px; }
  `,
})
export class ProductRuleDialogComponent implements OnInit {
  private readonly assist = inject(RuleAssistService);
  private readonly rules = inject(RulesService);
  private readonly snack = inject(MatSnackBar);
  protected readonly data = inject<ProductRuleDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<ProductRuleDialogComponent, ProductCelRule>>(MatDialogRef);

  protected readonly scopeTypes: RuleScopeType[] = ['PRODUCT', 'LOB', 'TENANT', 'CLIENT'];
  protected readonly ruleTypes: RuleType[] = [
    'PRE_QUOTE_VALIDATION',
    'POST_QUOTE_VALIDATION',
    'PRE_SAVE_VALIDATION',
    'UNDERWRITING',
  ];
  protected readonly isNew = this.data.rule.id == null;
  protected readonly model: ProductCelRule = {
    ...this.data.rule,
    scopeType: this.data.rule.scopeType || 'PRODUCT',
    scopeCode: this.data.rule.scopeCode || this.data.productCode,
    code: this.data.rule.code ?? '',
    name: this.data.rule.name ?? '',
    priority: this.data.rule.priority ?? 100,
    llmText: this.data.rule.llmText ?? '',
    expression: this.data.rule.expression ?? '',
    message: this.data.rule.message ?? '',
  };
  protected readonly llmReady = signal(true);
  protected readonly asking = signal(false);
  protected readonly saving = signal(false);

  ngOnInit(): void {
    this.assist.llmConfig().subscribe({
      next: (view) => this.llmReady.set(!!view.configured && !!view.enabled),
      error: () => this.llmReady.set(false),
    });
  }

  protected canAsk(): boolean {
    return !this.asking() && !!(this.model.llmText ?? '').trim();
  }

  protected askLlm(): void {
    const text = (this.model.llmText ?? '').trim();
    if (!text || this.asking()) {
      return;
    }
    if (this.model.scopeType === 'TENANT' || this.model.scopeType === 'CLIENT') {
      this.snack.open('LLM для областей TENANT и CLIENT не поддерживается', 'Закрыть', { duration: 3500 });
      return;
    }
    const scopeCode = (this.model.scopeCode || this.data.productCode || '').trim();
    if (!scopeCode) {
      this.snack.open('Укажите код области', 'Закрыть', { duration: 3000 });
      return;
    }
    if (this.model.scopeType === 'LOB') {
      this.asking.set(true);
      this.assist.assistLob(scopeCode, text).subscribe({
        next: (response) => this.applyLlm(response),
        error: (error: unknown) => this.failLlm(bffErrorMessage(error, 'LLM не ответил')),
      });
      return;
    }
    if (this.data.productId != null) {
      this.asking.set(true);
      this.assist.assistProduct(this.data.productId, this.data.versionNo, text).subscribe({
        next: (response) => this.applyLlm(response),
        error: (error: unknown) => this.failLlm(bffErrorMessage(error, 'LLM не ответил')),
      });
      return;
    }
    this.asking.set(true);
    this.assist.products().pipe(
      map((products) => this.resolveProduct(products, scopeCode)),
      catchError(() => {
        this.failLlm('Не удалось загрузить список продуктов');
        return of(null);
      }),
    ).subscribe((context) => {
      if (!context) {
        return;
      }
      this.assist.assistProduct(context.productId, context.versionNo, text).subscribe({
        next: (response) => this.applyLlm(response),
        error: (error: unknown) => this.failLlm(bffErrorMessage(error, 'LLM не ответил')),
      });
    });
  }

  private resolveProduct(products: ProductListItem[], code: string): { productId: number; versionNo: number } | null {
    const product = products.find((item) => item.code === code);
    const versionNo = product?.devVersionNo ?? product?.prodVersionNo;
    if (!product?.id || !versionNo) {
      this.failLlm(product ? 'У продукта нет версии для LLM' : `Продукт не найден: ${code}`);
      return null;
    }
    return { productId: product.id, versionNo };
  }

  protected valid(): boolean {
    const m = this.model;
    return !!(m.code?.trim() && m.name?.trim() && m.expression?.trim() && m.message?.trim());
  }

  protected save(): void {
    if (!this.valid() || this.saving()) {
      return;
    }
    const m = this.model;
    const rule: Rule = {
      id: m.id,
      code: m.code!.trim(),
      name: m.name!.trim(),
      scopeType: m.scopeType as RuleScopeType,
      scopeCode: m.scopeCode ?? this.data.productCode,
      ruleType: m.ruleType as RuleType,
      priority: Number(m.priority ?? 100),
      recordStatus: m.recordStatus,
      expressionLanguage: m.expressionLanguage || 'CEL',
      expression: m.expression!.trim(),
      message: m.message!.trim(),
      llmText: m.llmText ?? '',
    };
    this.saving.set(true);
    const request = rule.id == null ? this.rules.create(rule) : this.rules.update(rule.id, rule);
    request.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.snack.open(this.isNew ? 'Правило создано' : 'Правило сохранено', 'Закрыть', { duration: 2000, panelClass: 'pt-snack-success' });
        this.ref.close({ ...rule, ...saved });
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
      this.failLlm(response.errors?.join('; ') || 'LLM вернул ошибку');
      return;
    }
    const draft = response.result;
    if (!draft?.condition) {
      this.snack.open('В ответе нет CEL-выражения', 'Закрыть', { duration: 3000 });
      return;
    }
    this.model.expression = draft.condition;
    if (draft.code && !this.model.code) {
      this.model.code = draft.code;
    }
    if (draft.name && !this.model.name) {
      this.model.name = draft.name;
    }
    if (draft.message) {
      this.model.message = draft.message;
    }
    this.snack.open(response.warnings?.length ? response.warnings.join('; ') : 'CEL-выражение подставлено', 'Закрыть', { duration: 3000, panelClass: 'pt-snack-success' });
  }

  private failLlm(message: string): void {
    this.asking.set(false);
    this.snack.open(message, 'Закрыть', { duration: 4000, panelClass: 'pt-snack-error' });
  }
}
