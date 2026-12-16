import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { bffErrorMessage } from '../../core/bff/bff-error';
import { CatalogApiService } from '../../core/api/catalog-api.service';
import {
  CalculatorTemplate,
  LobCover,
  LobDocument,
  LobExtensionAttributeRequest,
  LobFile,
  LobVar,
  PolicyVar,
  ProductCelRule,
  emptyLob,
  normalizeLob,
} from '../../core/api/catalog.models';
import { downloadJson, pickJsonFile } from '../../core/api/json-file';
import { RulesService } from '../../core/api/rules.service';
import { PageHeaderComponent } from '../../shared/ui/page-header/page-header.component';
import { DialogField, FieldsDialogComponent } from '../../shared/ui/fields-dialog/fields-dialog.component';
import { SchemaTreeComponent } from '../products/schema-tree.component';
import { ProductRuleDialogComponent } from '../products/product-rule-dialog.component';
import { ActionButtonComponent } from '../../shared/ui/action-button/action-button.component';
import { LlmPromptComponent } from '../../shared/ui/llm-prompt/llm-prompt.component';
import { TariffTablesComponent } from '../../shared/ui/tariff-tables/tariff-tables.component';
import { TariffTable } from '../../shared/ui/tariff-tables/tariff-table.model';
import { ExtensionAttrDialogComponent } from './extension-attr-dialog.component';
import { FormulaTemplatesComponent } from './formula-templates.component';
import { LobFileDialogComponent } from './lob-file-dialog.component';
import { TemplateNameDialogComponent } from './template-name-dialog.component';

const VAR_TYPE_OPTIONS = ['IN', 'VAR', 'CONST'];
const VAR_DATA_TYPES = ['STRING', 'NUMBER', 'OBJECT'];

function schemaFields(withCode: boolean, lockTypes = false): DialogField[] {
  const fields: DialogField[] = [];
  if (withCode) {
    fields.push({ key: 'varCode', label: 'Код' });
  }
  fields.push(
    { key: 'varName', label: 'Название' },
    { key: 'varPath', label: 'Путь', disabled: lockTypes },
    { key: 'varType', label: 'Тип', kind: 'select', options: VAR_TYPE_OPTIONS, disabled: lockTypes },
    { key: 'varDataType', label: 'Тип данных', kind: 'select', options: VAR_DATA_TYPES, disabled: lockTypes },
    { key: 'format', label: 'Формат', hint: '@email или регулярное выражение', maxlength: 100 },
    { key: 'example', label: 'Пример', maxlength: 100 },
  );
  return fields;
}
@Component({
  selector: 'pt-business-line-edit-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSnackBarModule,
    MatTabsModule,
    MatTooltipModule,
    PageHeaderComponent,
    SchemaTreeComponent,
    ActionButtonComponent,
    LlmPromptComponent,
    TariffTablesComponent,
    FormulaTemplatesComponent,
  ],
  templateUrl: './business-line-edit-page.component.html',
  styleUrl: '../catalog/sheet.scss',
})
export class BusinessLineEditPageComponent implements OnInit {
  private readonly api = inject(CatalogApiService);
  private readonly rules = inject(RulesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);

  protected readonly isNew = signal(true);
  protected readonly saving = signal(false);
  protected readonly dirty = signal(false);
  protected readonly asking = signal(false);
  protected readonly agentOpen = signal(false);
  protected readonly tablesAgentOpen = signal(false);
  protected line: LobDocument = emptyLob();
  protected coverPrompt = '';
  protected coefficientPrompt = '';
  protected templates: CalculatorTemplate[] = [];
  protected lobRules: ProductCelRule[] = [];
  protected readonly rulesLoading = signal(false);
  protected readonly celGroups = [
    { ruleType: 'PRE_QUOTE_VALIDATION', title: 'PRE QUOTE' },
    { ruleType: 'POST_QUOTE_VALIDATION', title: 'POST QUOTE' },
    { ruleType: 'PRE_SAVE_VALIDATION', title: 'PRE SAVE' },
    { ruleType: 'UNDERWRITING', title: 'UNDERWRITING' },
  ];

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id || id === 'new') {
      this.isNew.set(true);
      return;
    }
    this.isNew.set(false);
    this.api.lob(id).subscribe({
      next: (line) => {
        this.line = normalizeLob(line);
        this.loadTemplates();
      },
      error: (error: unknown) => this.fail(error, 'Линия бизнеса не найдена'),
    });
  }

  protected touch(): void {
    this.dirty.set(true);
  }

  protected schemaTreeVars(): LobVar[] {
    return this.line.mpVars.filter((item) => this.isSchemaTreeVar(item));
  }

  protected textVars(): LobVar[] {
    return this.line.mpVars.filter((item) => item.varType === 'TEXT');
  }

  protected save(): void {
    if (!this.line.mpCode.trim() || !this.line.mpName.trim()) {
      this.snack.open('Укажите код и название', 'Закрыть', { duration: 2500 });
      return;
    }
    this.saving.set(true);
    const request = this.isNew() || !this.line.id
      ? this.api.createLob(this.line)
      : this.api.updateLob(this.line.id, this.line);
    request.subscribe({
      next: (saved) => {
        this.line = normalizeLob(saved);
        this.isNew.set(false);
        this.dirty.set(false);
        this.saving.set(false);
        this.snack.open('Сохранено', 'Закрыть', { duration: 2000 });
        this.loadTemplates();
        if (saved.id) {
          void this.router.navigate(['/business-lines', saved.id], { replaceUrl: true });
        }
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error, 'Не удалось сохранить линию');
      },
    });
  }

  protected exportFile(): void {
    downloadJson(`lob_${this.line.mpCode || 'new'}.json`, this.line);
  }

  protected async importFile(): Promise<void> {
    const payload = await pickJsonFile();
    if (payload === undefined) {
      this.snack.open('Файл содержит некорректный JSON', 'Закрыть', { duration: 3000 });
      return;
    }
    if (!payload || typeof payload !== 'object') {
      return;
    }
    const imported = normalizeLob(payload as LobDocument);
    imported.id = this.line.id;
    this.line = imported;
    this.touch();
  }

  protected addVar(text: boolean): void {
    const fields = text
      ? [
          { key: 'varCode', label: 'Код' },
          { key: 'varName', label: 'Название' },
          { key: 'varValue', label: 'Шаблон текста', kind: 'textarea' as const },
        ]
      : schemaFields(true);
    this.dialog.open(FieldsDialogComponent, {
      width: '520px',
      data: { title: text ? 'Строка' : 'Поле схемы', fields, value: text ? {} : { varType: 'IN', varDataType: 'STRING' } },
    }).afterClosed().subscribe((result) => {
      if (!result) {
        return;
      }
      const variable: LobVar = {
        varCode: String(result['varCode'] ?? '').trim(),
        varName: String(result['varName'] ?? ''),
        varPath: String(result['varPath'] ?? ''),
        varType: text ? 'TEXT' : String(result['varType'] ?? 'IN'),
        varDataType: text ? 'STRING' : String(result['varDataType'] ?? 'STRING'),
        varValue: text ? String(result['varValue'] ?? '') : '',
        format: text ? undefined : String(result['format'] ?? '').trim(),
        example: text ? undefined : String(result['example'] ?? '').trim(),
        varNr: this.line.mpVars.length + (text ? 1000 : 1),
      };
      if (!variable.varCode) {
        return;
      }
      this.line.mpVars = [...this.line.mpVars, variable];
      this.touch();
    });
  }

  protected editVar(variable: PolicyVar): void {
    const text = (variable.varType ?? '').toUpperCase() === 'TEXT';
    const fields = text
      ? [
          { key: 'varName', label: 'Название' },
          { key: 'varValue', label: 'Шаблон текста', kind: 'textarea' as const },
        ]
      : schemaFields(false, true);
    this.dialog.open(FieldsDialogComponent, {
      width: '520px',
      data: {
        title: variable.varCode,
        fields,
        value: { ...variable },
      },
    }).afterClosed().subscribe((result) => {
      if (!result) {
        return;
      }
      Object.assign(variable, {
        varName: result['varName'],
        varPath: variable.varPath,
        varType: variable.varType,
        varDataType: variable.varDataType,
        varValue: text ? result['varValue'] : variable.varValue,
        format: text ? variable.format : String(result['format'] ?? '').trim(),
        example: text ? variable.example : String(result['example'] ?? '').trim(),
      });
      this.touch();
    });
  }

  protected deleteVar(variable: LobVar): void {
    this.line.mpVars = this.line.mpVars.filter((item) => item !== variable);
    this.touch();
  }

  protected hideSchemaVar(variable: PolicyVar): void {
    const target = this.line.mpVars.find((item) => item === (variable as LobVar));
    if (!target) {
      return;
    }
    this.markSchemaBranch(target, true);
    this.line.mpVars = [...this.line.mpVars];
    this.touch();
    this.snack.open(`Скрыто из дерева: ${target.varName} (${target.varCode})`, 'Закрыть', { duration: 2500 });
  }

  protected restoreSchemaVar(variable: PolicyVar): void {
    const seen = new Set<LobVar>();
    let current = this.line.mpVars.find((item) => item === (variable as LobVar));
    while (current && !seen.has(current)) {
      seen.add(current);
      current.isDeleted = false;
      current = this.parentOf(current);
    }
    this.line.mpVars = [...this.line.mpVars];
    this.touch();
  }

  private isSchemaTreeVar(variable: LobVar): boolean {
    const seen = new Set<LobVar>();
    let current: LobVar | undefined = variable;
    while (current && !seen.has(current)) {
      if ((current.varType ?? '').trim().toUpperCase() === 'OBJECT') {
        return true;
      }
      seen.add(current);
      current = this.parentOf(current);
    }
    return false;
  }

  private parentOf(variable: LobVar): LobVar | undefined {
    if (variable.parent_id == null) {
      return undefined;
    }
    const parentId = Number(variable.parent_id);
    return this.line.mpVars.find((item) => item.id != null && Number(item.id) === parentId);
  }

  private markSchemaBranch(variable: LobVar, deleted: boolean): void {
    variable.isDeleted = deleted;
    if (variable.id == null) {
      return;
    }
    const id = Number(variable.id);
    for (const child of this.line.mpVars) {
      if (child.parent_id != null && Number(child.parent_id) === id && this.isSchemaTreeVar(child)) {
        this.markSchemaBranch(child, deleted);
      }
    }
  }

  protected addExtensionAttr(parent: PolicyVar): void {
    const code = parent.varCode;
    if (code !== 'pl_attr' && code !== 'io_attr') {
      return;
    }
    const apiParent: LobExtensionAttributeRequest['parent'] = code === 'pl_attr' ? 'POLICY' : 'INSOBJECT';
    this.dialog.open(ExtensionAttrDialogComponent, {
      width: '420px',
      data: { parent: apiParent, parentLabel: parent.varName || code },
    }).afterClosed().subscribe((body: LobExtensionAttributeRequest | undefined) => {
      if (!body) {
        return;
      }
      const varCode = (apiParent === 'POLICY' ? 'pl_attr_' : 'io_attr_') + body.code;
      if (this.line.mpVars.some((item) => item.varCode === varCode)) {
        this.snack.open(`Код уже есть: ${varCode}`, 'Закрыть', { duration: 3000 });
        return;
      }
      if (this.line.id == null) {
        this.line.mpVars = [...this.line.mpVars, this.localExtensionAttr(parent, body)];
        this.touch();
        this.snack.open(`Добавлен параметр: ${body.varName} (${varCode})`, 'Закрыть', { duration: 2500 });
        return;
      }
      this.api.createExtensionAttribute(this.line.id, body, this.line.lockVersion).subscribe({
        next: (created) => {
          if (created.lockVersion != null) {
            this.line.lockVersion = created.lockVersion;
          }
          this.absorbExtensionAttr(created.variable);
          this.snack.open(`Добавлен параметр: ${created.variable.varName || body.varName} (${created.variable.varCode || varCode})`, 'Закрыть', { duration: 2500 });
        },
        error: (error: unknown) => this.fail(error, 'Не удалось добавить параметр'),
      });
    });
  }

  protected addCover(): void {
    this.editCover(null);
  }

  protected editCover(cover: LobCover | null): void {
    this.dialog.open(FieldsDialogComponent, {
      width: '520px',
      data: {
        title: cover ? cover.coverCode : 'Покрытие',
        fields: [
          { key: 'coverCode', label: 'Код' },
          { key: 'coverName', label: 'Название' },
          { key: 'risks', label: 'Риски', kind: 'textarea' },
        ],
        value: cover ? { ...cover } : {},
      },
    }).afterClosed().subscribe((result) => {
      if (!result) {
        return;
      }
      const next: LobCover = {
        coverCode: String(result['coverCode'] ?? '').trim(),
        coverName: String(result['coverName'] ?? ''),
        risks: String(result['risks'] ?? ''),
      };
      if (!next.coverCode) {
        return;
      }
      if (!cover) {
        this.line.mpCovers = [...this.line.mpCovers, next];
      } else {
        Object.assign(cover, next);
      }
      this.touch();
    });
  }

  protected deleteCover(cover: LobCover): void {
    this.line.mpCovers = this.line.mpCovers.filter((item) => item !== cover);
    this.touch();
  }

  protected askCoefficients(): void {
    const text = this.coefficientPrompt.trim();
    if (!text) {
      this.snack.open('Опишите тарифные таблицы', 'Закрыть', { duration: 2500 });
      return;
    }
    this.snack.open('Агент линии бизнеса собирает покрытия и правила. Тарифные таблицы задаются здесь вручную.', 'Закрыть', { duration: 4000 });
  }

  protected askCovers(): void {
    const text = this.coverPrompt.trim();
    if (!text || !this.line.mpCode) {
      this.snack.open('Укажите код линии и описание покрытий', 'Закрыть', { duration: 2500 });
      return;
    }
    this.asking.set(true);
    this.api.assistLob(this.line.mpCode, text, 'COVER').subscribe({
      next: (response) => {
        this.asking.set(false);
        if (response.success === false) {
          const message = response.errors?.filter(Boolean).join('; ') || 'LLM не вернул покрытия';
          this.snack.open(message, 'Закрыть', { duration: 4000 });
          return;
        }
        const drafts = this.coverDrafts(response.result);
        const known = new Set(this.line.mpCovers.map((item) => item.coverCode.toUpperCase()));
        const added = drafts.filter((item) => item.coverCode && !known.has(item.coverCode.toUpperCase()));
        this.line.mpCovers = [...this.line.mpCovers, ...added];
        if (added.length) {
          this.touch();
        }
        const message = added.length ? `Добавлено покрытий: ${added.length}` : 'Новых покрытий нет';
        this.snack.open(response.warnings?.filter(Boolean).join('; ') || message, 'Закрыть', { duration: 3000 });
      },
      error: (error: unknown) => {
        this.asking.set(false);
        this.fail(error, 'LLM не ответил');
      },
    });
  }

  protected addFile(): void {
    this.api.listFileTypes().subscribe({
      next: (types) => this.openFileDialog(null, types ?? []),
      error: () => this.openFileDialog(null, []),
    });
  }

  protected editFile(file: LobFile): void {
    this.api.listFileTypes().subscribe({
      next: (types) => this.openFileDialog(file, types ?? []),
      error: () => this.openFileDialog(file, []),
    });
  }

  protected onTab(index: number): void {
    if (index === 4) {
      this.loadLobRules();
    }
  }

  protected lobRulesOf(ruleType: string): ProductCelRule[] {
    return this.lobRules
      .filter((rule) => rule.ruleType === ruleType)
      .sort((left, right) => (left.priority ?? 100) - (right.priority ?? 100));
  }

  protected addLobRule(ruleType: string): void {
    if (!this.line.mpCode.trim()) {
      this.snack.open('Сначала укажите код линии и сохраните её', 'Закрыть', { duration: 3000 });
      return;
    }
    this.openLobRule({
      ruleType,
      priority: 100,
      code: '',
      name: '',
      llmText: '',
      message: '',
      expression: '',
      scopeType: 'LOB',
      scopeCode: this.line.mpCode,
    }, (rule) => {
      this.lobRules = [...this.lobRules, rule];
    });
  }

  protected editLobRule(rule: ProductCelRule): void {
    this.openLobRule({
      ...rule,
      scopeType: 'LOB',
      scopeCode: rule.scopeCode || this.line.mpCode,
    }, (updated) => {
      this.lobRules = this.lobRules.map((item) => item.id === updated.id ? updated : item);
    });
  }

  protected deleteLobRule(rule: ProductCelRule): void {
    if (rule.id == null) {
      this.lobRules = this.lobRules.filter((item) => item !== rule);
      return;
    }
    if (!confirm(`Деактивировать правило «${rule.name}» (${rule.code})?`)) {
      return;
    }
    this.rules.delete(rule.id).subscribe({
      next: () => {
        this.lobRules = this.lobRules.filter((item) => item.id !== rule.id);
        this.snack.open('Правило деактивировано', 'Закрыть', { duration: 2000 });
      },
      error: (error: unknown) => this.fail(error, 'Не удалось деактивировать правило'),
    });
  }

  protected deleteFile(file: LobFile): void {
    this.line.mpFiles = this.line.mpFiles.filter((item) => item !== file);
    this.touch();
  }

  protected onTariffTables(tables: TariffTable[]): void {
    this.line.mpCoefficients = tables as typeof this.line.mpCoefficients;
    this.touch();
  }

  protected renameTemplate(template: CalculatorTemplate): void {
    if (template.calculatorId == null) {
      return;
    }
    this.dialog.open(TemplateNameDialogComponent, {
      width: '420px',
      data: { templateName: template.calculatorName ?? '' },
    }).afterClosed().subscribe((name: string | undefined) => {
      const next = name?.trim();
      if (!next || next === (template.calculatorName ?? '')) {
        return;
      }
      this.api.renameTemplate(template.calculatorId!, next).subscribe({
        next: () => this.loadTemplates(),
        error: (error: unknown) => this.fail(error, 'Не удалось переименовать шаблон'),
      });
    });
  }

  protected deleteTemplate(template: CalculatorTemplate): void {
    if (template.calculatorId == null || !confirm('Удалить шаблон?')) {
      return;
    }
    this.api.deleteTemplate(template.calculatorId).subscribe({
      next: () => this.loadTemplates(),
      error: (error: unknown) => this.fail(error, 'Не удалось удалить шаблон'),
    });
  }

  protected back(): void {
    void this.router.navigate(['/business-lines']);
  }

  private openFileDialog(file: LobFile | null, fileTypes: { code: string; name: string }[]): void {
    this.dialog.open(LobFileDialogComponent, {
      width: '480px',
      data: { file, fileTypes },
    }).afterClosed().subscribe((result: LobFile | undefined) => {
      if (!result) {
        return;
      }
      const fileCode = result.fileCode.toLowerCase();
      const duplicate = this.line.mpFiles.some((item) => item !== file && item.fileCode.toLowerCase() === fileCode);
      if (duplicate) {
        this.snack.open('Код файла должен быть уникальным', 'Закрыть', { duration: 2500 });
        return;
      }
      if (!file) {
        this.line.mpFiles = [...this.line.mpFiles, { fileCode, fileName: result.fileName }];
      } else {
        file.fileName = result.fileName;
      }
      this.touch();
    });
  }

  private openLobRule(rule: ProductCelRule, apply: (rule: ProductCelRule) => void): void {
    this.dialog.open(ProductRuleDialogComponent, {
      width: '640px',
      data: {
        rule,
        productCode: this.line.mpCode,
        versionNo: 0,
      },
    }).afterClosed().subscribe((saved: ProductCelRule | undefined) => {
      if (saved) {
        apply(saved);
      }
    });
  }

  private loadLobRules(): void {
    const code = this.line.mpCode.trim();
    if (!code) {
      this.lobRules = [];
      return;
    }
    this.rulesLoading.set(true);
    this.rules.list({ scopeType: 'LOB', scopeCode: code }).subscribe({
      next: (items) => {
        this.lobRules = items ?? [];
        this.rulesLoading.set(false);
      },
      error: (error: unknown) => {
        this.lobRules = [];
        this.rulesLoading.set(false);
        this.fail(error, 'Не удалось загрузить правила');
      },
    });
  }

  private localExtensionAttr(parent: PolicyVar, body: LobExtensionAttributeRequest): LobVar {
    const policy = body.parent === 'POLICY';
    return {
      id: -Math.abs(Date.now() % 1_000_000_000),
      parent_id: parent.id,
      varCode: (policy ? 'pl_attr_' : 'io_attr_') + body.code,
      varName: body.varName,
      varType: 'IN',
      varPath: (policy ? 'attributes.' : 'insuredObjects[0].attributes.') + body.code,
      varDataType: body.varDataType,
      varValue: '',
      varNr: 0,
      varList: body.varList ?? undefined,
      format: body.format ?? undefined,
      example: body.example ?? undefined,
      isSystem: false,
      isDeleted: false,
    };
  }

  private absorbExtensionAttr(created: LobVar): void {
    const row: LobVar = {
      ...created,
      id: created.id != null ? Number(created.id) : undefined,
      parent_id: created.parent_id != null ? Number(created.parent_id) : undefined,
      varNr: Number(created.varNr) || 0,
      varValue: created.varValue ?? '',
      isDeleted: false,
    };
    const index = this.line.mpVars.findIndex((item) => item.varCode === row.varCode);
    this.line.mpVars = index >= 0
      ? this.line.mpVars.map((item, i) => i === index ? { ...item, ...row } : item)
      : [...this.line.mpVars, row];
  }

  private loadTemplates(): void {
    if (!this.line.mpCode) {
      this.templates = [];
      return;
    }
    this.api.templates(this.line.mpCode).subscribe({
      next: (items) => {
        this.templates = items ?? [];
      },
      error: () => {
        this.templates = [];
      },
    });
  }

  private coverDrafts(result: unknown): LobCover[] {
    const list = Array.isArray(result)
      ? result
      : result && typeof result === 'object' && Array.isArray((result as { covers?: unknown[] }).covers)
        ? (result as { covers: unknown[] }).covers
        : result ? [result] : [];
    return list.map((item) => {
      const row = item as { code?: string; coverCode?: string; name?: string; coverName?: string; risks?: string };
      return {
        coverCode: (row.coverCode || row.code || '').trim(),
        coverName: (row.coverName || row.name || '').trim(),
        risks: row.risks || '',
      };
    }).filter((item) => item.coverCode && item.coverName);
  }

  private fail(error: unknown, fallback: string): void {
    this.snack.open(bffErrorMessage(error, fallback), 'Закрыть', { duration: 3500 });
  }
}
