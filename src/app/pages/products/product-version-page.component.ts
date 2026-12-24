import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { marked } from 'marked';
import { forkJoin } from 'rxjs';
import { switchMap } from 'rxjs/operators';

import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { bffErrorMessage } from '../../core/bff/bff-error';
import { CatalogApiService } from '../../core/api/catalog-api.service';
import {
  Deductible,
  InsuranceCompany,
  LobFile,
  PackageFile,
  PolicyForm,
  PolicyVar,
  ProductCelRule,
  ProductCover,
  ProductPackage,
  ProductVersion,
  QuoteValidator,
  RefFileRenderType,
  emptyProduct,
  normalizeProduct,
} from '../../core/api/catalog.models';
import { downloadJson, pickJsonFile } from '../../core/api/json-file';
import { TenantContext } from '../../core/tenant/tenant-context';
import { RefDataItem, RefDictsService } from '../../core/api/refdicts.service';
import { ActionButtonComponent } from '../../shared/ui/action-button/action-button.component';
import { LlmPromptComponent } from '../../shared/ui/llm-prompt/llm-prompt.component';
import { PageHeaderComponent } from '../../shared/ui/page-header/page-header.component';
import { FieldsDialogComponent } from '../../shared/ui/fields-dialog/fields-dialog.component';
import {
  PackageFileDialogComponent,
  PackageFileDialogResult,
} from './package-file-dialog.component';
import { ProductRuleDialogComponent } from './product-rule-dialog.component';
import { SchemaTreeComponent } from './schema-tree.component';
import { SchemaVarDialogComponent } from './schema-var-dialog.component';
import { buildProductSalesOpenApiYaml } from './openapi-from-schema';
import { RulesService } from '../../core/api/rules.service';

@Component({
  selector: 'pt-product-version-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSnackBarModule,
    MatTabsModule,
    MatTooltipModule,
    PageHeaderComponent,
    ActionButtonComponent,
    LlmPromptComponent,
    SchemaTreeComponent,
  ],
  templateUrl: './product-version-page.component.html',
  styleUrls: ['../catalog/sheet.scss', './product-packages.scss', './product-side.scss'],
})
export class ProductVersionPageComponent implements OnInit {
  private readonly api = inject(CatalogApiService);
  private readonly rules = inject(RulesService);
  private readonly dicts = inject(RefDictsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly tenant = inject(TenantContext);
  private readonly docPdf = viewChild<ElementRef<HTMLElement>>('docPdf');

  protected readonly saving = signal(false);
  protected readonly dirty = signal(false);
  protected readonly agentOpen = signal(false);
  protected readonly asking = signal(false);
  protected packagePrompt = '';
  protected product: ProductVersion = emptyProduct();
  protected companies: InsuranceCompany[] = [];
  protected forms: PolicyForm[] = [];
  protected paymentTypes: RefDataItem[] = [];
  protected installmentTypes: RefDataItem[] = [];
  protected contractCurrencies: RefDataItem[] = [];
  protected currencies: RefDataItem[] = [];
  protected readonly openPackages = signal<ReadonlySet<string>>(new Set());
  private readonly coverNames = signal<ReadonlyMap<string, string>>(new Map());
  private lobCoverCodes: string[] = [];
  private lobFiles: LobFile[] = [];
  private readonly defaultRenderTypes: RefFileRenderType[] = [
    { code: 'FORM', name: 'Pdf form' },
    { code: 'STATIC', name: 'Pdf Файл без обработки' },
    { code: 'IOLIST1', name: 'Список застрахованных 1' },
    { code: 'IOLIST2', name: 'Список застрахованных 2' },
  ];
  protected documentationHtml: SafeHtml | null = null;
  protected documentationMarkdown = '';
  protected documentationLoaded = false;
  protected downloadingApi = false;
  protected replacingExample = false;
  protected exampleType: 'quote' | 'policy' = 'quote';
  protected exampleRequest = '';
  protected exampleResponse = '';

  ngOnInit(): void {
    this.api.insuranceCompanies().subscribe({ next: (items) => { this.companies = items ?? []; }, error: () => { this.companies = []; } });
    this.api.policyForms().subscribe({ next: (items) => { this.forms = items ?? []; }, error: () => { this.forms = []; } });
    this.loadRef('paymentType', (items) => { this.paymentTypes = items; });
    this.loadRef('installmentType', (items) => { this.installmentTypes = items; });
    this.loadRef('contractCurrencyCode', (items) => { this.contractCurrencies = items; });
    this.loadRef('currencyCode', (items) => { this.currencies = items; });
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const versionNo = Number(this.route.snapshot.paramMap.get('versionNo'));
    this.api.product(id, versionNo).subscribe({
      next: (product) => {
        this.product = normalizeProduct(product);
        this.loadCoverNames(this.product.lob);
      },
      error: (error: unknown) => this.fail(error, 'Продукт не найден'),
    });
  }

  private loadRef(code: string, assign: (items: RefDataItem[]) => void): void {
    this.dicts.listItems(code).subscribe({
      next: (items) => assign(items ?? []),
      error: () => assign([]),
    });
  }

  protected get locked(): boolean {
    return this.product.versionStatus === 'PROD';
  }

  protected touch(): void {
    this.dirty.set(true);
  }

  protected save(): void {
    if (this.locked || this.product.id == null) {
      return;
    }
    if (!this.product.code || !this.product.name || !this.product.lob) {
      this.snack.open('Заполните линию, код и название', 'Закрыть', { duration: 2500 });
      return;
    }
    this.saving.set(true);
    this.api.updateProduct(this.product.id, this.product.versionNo, this.product).subscribe({
      next: (saved) => {
        this.product = normalizeProduct(saved);
        this.dirty.set(false);
        this.saving.set(false);
        this.snack.open('Сохранено', 'Закрыть', { duration: 2000 });
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error, 'Не удалось сохранить продукт');
      },
    });
  }

  protected publish(): void {
    if (this.product.id == null || this.dirty()) {
      this.snack.open('Сначала сохраните изменения', 'Закрыть', { duration: 2500 });
      return;
    }
    this.api.publishProduct(this.product.id, this.product.versionNo, this.product.lockVersion).subscribe({
      next: (saved) => this.openVersion(saved),
      error: (error: unknown) => this.fail(error, 'Не удалось вывести в прод'),
    });
  }

  protected newVersion(): void {
    if (this.product.id == null) {
      return;
    }
    this.api.createProductVersion(this.product.id, this.product.versionNo).subscribe({
      next: (saved) => this.openVersion(saved),
      error: (error: unknown) => this.fail(error, 'Не удалось создать версию'),
    });
  }

  protected deleteVersion(): void {
    if (this.product.id == null || !confirm('Удалить эту версию?')) {
      return;
    }
    this.api.deleteProductVersion(this.product.id, this.product.versionNo, this.product.lockVersion).subscribe({
      next: () => void this.router.navigate(['/products']),
      error: (error: unknown) => this.fail(error, 'Не удалось удалить версию'),
    });
  }

  protected exportFile(): void {
    downloadJson(`product_${this.product.code || 'new'}.json`, this.product);
  }

  protected async importFile(): Promise<void> {
    const payload = await pickJsonFile();
    if (!payload || typeof payload !== 'object') {
      if (payload === undefined) {
        this.snack.open('Файл содержит некорректный JSON', 'Закрыть', { duration: 3000 });
      }
      return;
    }
    const imported = normalizeProduct(payload as ProductVersion);
    imported.id = this.product.id;
    imported.versionNo = this.product.versionNo;
    imported.versionStatus = this.product.versionStatus;
    imported.lockVersion = this.product.lockVersion;
    this.product = imported;
    this.touch();
  }

  protected packageOpen(code: string): boolean {
    return this.openPackages().has(code);
  }

  protected togglePackage(code: string): void {
    const next = new Set(this.openPackages());
    if (next.has(code)) {
      next.delete(code);
    } else {
      next.add(code);
    }
    this.openPackages.set(next);
  }

  protected coverTitle(cover: ProductCover): string {
    return this.coverNames().get(cover.code)?.trim() || cover.code || 'Покрытие';
  }

  protected addPackage(): void {
    this.editPackage(null);
  }

  protected askPackages(): void {
    const text = this.packagePrompt.trim();
    if (!text || this.asking() || this.locked) {
      return;
    }
    if (this.product.id == null) {
      this.snack.open('Сначала сохраните продукт', 'Закрыть', { duration: 3000 });
      return;
    }
    this.asking.set(true);
    this.api.assistProduct(this.product.id, this.product.versionNo, text, 'PACKAGE').subscribe({
      next: (response) => {
        this.asking.set(false);
        if (response.success === false) {
          this.snack.open(response.errors?.filter(Boolean).join('; ') || 'LLM не вернул пакеты', 'Закрыть', { duration: 4000 });
          return;
        }
        const summary = this.applyPackageDrafts(this.packageDrafts(response.result));
        const message = summary.packagesAdded || summary.coversAdded
          ? `Пакеты: +${summary.packagesAdded}, покрытия: +${summary.coversAdded}`
          : 'Новых пакетов и покрытий нет';
        this.snack.open(response.warnings?.filter(Boolean).join('; ') || message, 'Закрыть', { duration: 3500 });
      },
      error: (error: unknown) => {
        this.asking.set(false);
        this.snack.open(bffErrorMessage(error, 'LLM не ответил'), 'Закрыть', { duration: 3500 });
      },
    });
  }

  protected editPackage(item: ProductPackage | null): void {
    this.dialog.open(FieldsDialogComponent, {
      width: '480px',
      data: { title: 'Пакет', fields: [{ key: 'code', label: 'Код' }, { key: 'name', label: 'Название' }], value: item ? { ...item } : {} },
    }).afterClosed().subscribe((result) => {
      if (!result) {
        return;
      }
      const next = { code: String(result['code'] ?? '').trim(), name: String(result['name'] ?? ''), covers: item?.covers ?? [], files: item?.files ?? [] };
      if (!next.code) {
        return;
      }
      if (!item) {
        this.product.packages = [...this.product.packages, next];
        this.togglePackage(next.code);
      } else {
        Object.assign(item, next);
      }
      this.touch();
    });
  }

  protected deletePackage(item: ProductPackage): void {
    this.product.packages = this.product.packages.filter((row) => row !== item);
    const next = new Set(this.openPackages());
    next.delete(item.code);
    this.openPackages.set(next);
    this.touch();
  }

  protected openCalculator(item: ProductPackage): void {
    if (this.product.id == null) {
      return;
    }
    void this.router.navigate(['/products', this.product.id, 'versions', this.product.versionNo, 'packages', item.code, 'calculator']);
  }

  protected addCover(pkg: ProductPackage): void {
    this.editCover(pkg, null);
  }

  protected editCover(pkg: ProductPackage, item: ProductCover | null): void {
    if (this.dirty()) {
      this.snack.open('Сначала сохраните изменения продукта', 'Закрыть', { duration: 2500 });
      return;
    }
    this.dialog.open(FieldsDialogComponent, {
      width: '520px',
      data: {
        title: 'Покрытие',
        fields: [
          item
            ? { key: 'code', label: 'Код', kind: 'plain', text: this.coverCodeLabel(item.code) }
            : { key: 'code', label: 'Код', kind: 'select', options: this.coverCodeOptions() },
          { key: 'waitingPeriod', label: 'Период ожидания' },
          { key: 'coverageTerm', label: 'Срок покрытия' },
          { key: 'isMandatory', label: 'Обязательное', kind: 'checkbox' },
          { key: 'sumInsuredMode', label: 'Страховая сумма', kind: 'select', options: this.amountModeOptions },
          { key: 'premiumMode', label: 'Премия', kind: 'select', options: this.amountModeOptions },
          { key: 'deductibleMode', label: 'Франшиза', kind: 'select', options: this.deductibleModeOptions },
        ],
        value: item
          ? {
              ...item,
              sumInsuredMode: this.coverMode(item.sumInsuredMode),
              premiumMode: this.coverMode(item.premiumMode),
              deductibleMode: this.coverMode(item.deductibleMode),
            }
          : { isMandatory: true, sumInsuredMode: 'NONE', premiumMode: 'NONE', deductibleMode: 'NONE' },
      },
    }).afterClosed().subscribe((result) => {
      if (!result) {
        return;
      }
      const next: ProductCover = {
        code: String(result['code'] ?? item?.code ?? '').trim(),
        waitingPeriod: String(result['waitingPeriod'] ?? ''),
        coverageTerm: String(result['coverageTerm'] ?? ''),
        isMandatory: !!result['isMandatory'],
        sumInsuredMode: this.coverMode(result['sumInsuredMode']),
        premiumMode: this.coverMode(result['premiumMode']),
        deductibleMode: this.coverMode(result['deductibleMode']),
        deductibles: item?.deductibles ?? [],
        limits: item?.limits,
      };
      if (!next.code) {
        return;
      }
      if (!item) {
        this.persistNewCover(pkg, next);
        return;
      }
      this.persistCover(pkg, item, next);
    });
  }

  /** Новое покрытие уходит POST. Ответ — полный продукт, им заменяется контекст страницы. */
  private persistNewCover(pkg: ProductPackage, next: ProductCover): void {
    if (!this.canPersistCover()) {
      return;
    }
    this.api.addProductCover(this.product.id!, this.product.versionNo, pkg.code, next, this.product.lockVersion).subscribe({
      next: (saved) => this.applySavedProduct(saved, 'Покрытие добавлено'),
      error: (error: unknown) => this.fail(error, 'Не удалось добавить покрытие'),
    });
  }

  /** Правка покрытия уходит на сервер. Ответ — полный продукт, им заменяется контекст страницы. */
  private persistCover(pkg: ProductPackage, item: ProductCover, next: ProductCover): void {
    if (!this.canPersistCover()) {
      return;
    }
    this.api.updateProductCover(this.product.id!, this.product.versionNo, pkg.code, item.code, next, this.product.lockVersion).subscribe({
      next: (saved) => this.applySavedProduct(saved, 'Покрытие сохранено'),
      error: (error: unknown) => this.fail(error, 'Не удалось сохранить покрытие'),
    });
  }

  protected deleteCover(pkg: ProductPackage, item: ProductCover): void {
    if (!this.canPersistCover() || !confirm('Удалить покрытие?')) {
      return;
    }
    this.api.deleteProductCover(this.product.id!, this.product.versionNo, pkg.code, item.code, this.product.lockVersion).subscribe({
      next: (saved) => this.applySavedProduct(saved, 'Покрытие удалено'),
      error: (error: unknown) => this.fail(error, 'Не удалось удалить покрытие'),
    });
  }

  private canPersistCover(): boolean {
    if (this.locked || this.product.id == null) {
      return false;
    }
    if (this.dirty()) {
      this.snack.open('Сначала сохраните изменения продукта', 'Закрыть', { duration: 2500 });
      return false;
    }
    return true;
  }

  private applySavedProduct(saved: ProductVersion, message: string): void {
    this.product = normalizeProduct(saved);
    this.dirty.set(false);
    this.snack.open(message, 'Закрыть', { duration: 2000 });
  }

  protected addDeductible(cover: ProductCover): void {
    this.dialog.open(FieldsDialogComponent, {
      width: '480px',
      data: { title: 'Франшиза', fields: this.deductibleFields(), value: {} },
    }).afterClosed().subscribe((result) => {
      if (!result) {
        return;
      }
      cover.deductibles = [...cover.deductibles, this.deductibleFromDialog(result)];
      this.touch();
    });
  }

  protected editDeductible(cover: ProductCover, index: number): void {
    const current = cover.deductibles[index];
    if (!current) {
      return;
    }
    this.dialog.open(FieldsDialogComponent, {
      width: '480px',
      data: { title: 'Франшиза', fields: this.deductibleFields(), value: { ...current } },
    }).afterClosed().subscribe((result) => {
      if (!result) {
        return;
      }
      cover.deductibles = cover.deductibles.map((item, itemIndex) => itemIndex === index
        ? this.deductibleFromDialog(result, current)
        : item);
      this.touch();
    });
  }

  private deductibleFields() {
    return [
      { key: 'id', label: 'ID', kind: 'number' as const, required: true },
      { key: 'text', label: 'Текст', kind: 'textarea' as const, required: true },
    ];
  }

  private deductibleFromDialog(result: Record<string, unknown>, current?: Deductible): Deductible {
    const text = String(result['text'] ?? '');
    const next: Deductible = { ...(current ?? {}), text };
    const id = this.deductibleId(result['id']);
    if (id == null) {
      delete next.id;
    } else {
      next.id = id;
    }
    return next;
  }

  private deductibleId(value: unknown): number | undefined {
    if (value == null || value === '') {
      return undefined;
    }
    const id = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(id) ? id : undefined;
  }

  protected deleteDeductible(cover: ProductCover, index: number): void {
    cover.deductibles = cover.deductibles.filter((_, item) => item !== index);
    this.touch();
  }

  protected addFile(pkg: ProductPackage): void {
    if (!this.lobFiles.length) {
      this.snack.open('В LOB нет типов печатных форм (mpFiles)', 'Закрыть', { duration: 3000 });
      return;
    }
    this.api.listFileRenderTypes().subscribe({
      next: (renderTypes) => this.openPackageFileDialog(pkg, renderTypes?.length ? renderTypes : this.defaultRenderTypes),
      error: () => this.snack.open('Не удалось загрузить типы рендера', 'Закрыть', { duration: 3000 }),
    });
  }

  protected editPackageFile(pkg: ProductPackage, file: PackageFile): void {
    if (this.locked) {
      return;
    }
    this.api.listFileRenderTypes().subscribe({
      next: (renderTypes) => this.openPackageFileDialog(pkg, renderTypes?.length ? renderTypes : this.defaultRenderTypes, file),
      error: () => this.snack.open('Не удалось загрузить типы рендера', 'Закрыть', { duration: 3000 }),
    });
  }

  private openPackageFileDialog(pkg: ProductPackage, renderTypes: RefFileRenderType[], file?: PackageFile): void {
    const currentNr = file ? (file.fileNr ?? 1) : null;
    this.dialog.open(PackageFileDialogComponent, {
      width: '480px',
      data: {
        lobFiles: this.lobFileOptions(file),
        renderTypes: this.renderTypeOptions(renderTypes, file),
        existingKeys: (pkg.files ?? [])
          .filter((item) => !file || item.fileCode !== file.fileCode || (item.fileNr ?? 1) !== currentNr)
          .map((item) => ({
            fileCode: item.fileCode,
            fileNr: item.fileNr ?? 1,
          })),
        file,
      },
    }).afterClosed().subscribe((result: PackageFileDialogResult | undefined) => {
      if (!result) {
        return;
      }
      if (file) {
        this.applyPackageFileEdit(pkg, file, result);
        return;
      }
      if (!result.file) {
        pkg.files = [...pkg.files, {
          fileCode: result.fileCode,
          fileName: result.fileName,
          fileNr: result.fileNr,
          fileRenderType: result.fileRenderType || 'FORM',
          ...this.stampFrom(result),
        }];
        this.touch();
        this.snack.open('Файл добавлен', 'Закрыть', { duration: 3000 });
        return;
      }
      const uploaded = result.file;
      this.api.uploadFile(uploaded).subscribe({
        next: (response) => {
          const fileId = typeof response.id === 'string' ? parseInt(response.id, 10) : response.id;
          pkg.files = [...pkg.files, {
            fileCode: result.fileCode,
            fileName: uploaded.name || result.fileName,
            fileId,
            fileNr: result.fileNr,
            fileRenderType: result.fileRenderType || 'FORM',
            ...this.stampFrom(result),
          }];
          this.touch();
          this.snack.open('Файл добавлен', 'Закрыть', { duration: 3000 });
        },
        error: (error: unknown) => this.fail(error, 'Ошибка загрузки файла'),
      });
    });
  }

  /** Обновляет строку файла. Новый PDF уходит на сервер только если его выбрали в диалоге. */
  private applyPackageFileEdit(pkg: ProductPackage, file: PackageFile, result: PackageFileDialogResult): void {
    const write = (patch: Partial<PackageFile>): void => {
      pkg.files = pkg.files.map((item) => item === file ? { ...item, ...patch } : item);
      this.touch();
      this.snack.open('Файл обновлён', 'Закрыть', { duration: 3000 });
    };
    const meta: Partial<PackageFile> = {
      fileCode: result.fileCode,
      fileNr: result.fileNr,
      fileRenderType: result.fileRenderType || 'FORM',
      ...this.stampFrom(result),
    };
    if (!result.file) {
      write(file.fileId == null ? { ...meta, fileName: result.fileName } : meta);
      return;
    }
    const uploaded = result.file;
    this.api.uploadFile(uploaded).subscribe({
      next: (response) => {
        const fileId = typeof response.id === 'string' ? parseInt(response.id, 10) : response.id;
        write({
          ...meta,
          fileName: uploaded.name || result.fileName,
          fileId,
        });
      },
      error: (error: unknown) => this.fail(error, 'Ошибка загрузки файла'),
    });
  }

  private stampFrom(result: PackageFileDialogResult): Pick<PackageFile, 'page' | 'width' | 'coor_x' | 'coor_y'> {
    return {
      page: result.page || 'NONE',
      width: result.width,
      coor_x: result.coor_x,
      coor_y: result.coor_y,
    };
  }

  private lobFileOptions(file?: PackageFile): LobFile[] {
    const files = [...this.lobFiles];
    if (file?.fileCode && !files.some((item) => item.fileCode === file.fileCode)) {
      files.push({ fileCode: file.fileCode, fileName: file.fileName || file.fileCode });
    }
    return files;
  }

  private renderTypeOptions(renderTypes: RefFileRenderType[], file?: PackageFile): RefFileRenderType[] {
    const types = [...renderTypes];
    const code = file?.fileRenderType;
    if (code && !types.some((item) => item.code === code)) {
      types.push({ code, name: code });
    }
    return types;
  }

  protected uploadPackageFile(file: PackageFile): void {
    if (this.locked) {
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,application/pdf';
    input.onchange = () => {
      const selected = input.files?.[0];
      if (!selected) {
        return;
      }
      this.api.uploadFile(selected).subscribe({
        next: (response) => {
          file.fileId = typeof response.id === 'string' ? parseInt(response.id, 10) : response.id;
          file.fileName = selected.name;
          this.touch();
          this.snack.open('Файл загружен успешно', 'Закрыть', { duration: 3000 });
        },
        error: (error: unknown) => this.fail(error, 'Ошибка загрузки файла'),
      });
    };
    input.click();
  }

  protected downloadPackageFile(file: PackageFile): void {
    if (file.fileId == null) {
      this.snack.open('Файл не загружен', 'Закрыть', { duration: 3000 });
      return;
    }
    this.api.downloadFile(file.fileId).subscribe({
      next: ({ blob, filename }) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename && filename !== 'download' ? filename : (file.fileName || 'download');
        link.click();
        URL.revokeObjectURL(url);
        this.snack.open('Файл скачан', 'Закрыть', { duration: 2000 });
      },
      error: () => this.snack.open('Ошибка скачивания файла', 'Закрыть', { duration: 3000 }),
    });
  }

  protected deleteFile(pkg: ProductPackage, file: PackageFile): void {
    pkg.files = pkg.files.filter((item) => item !== file);
    this.touch();
  }

  private packageDrafts(result: unknown): Array<{ code?: string; name?: string; covers?: unknown[] }> {
    if (Array.isArray(result)) {
      return result.filter((item): item is { code?: string; name?: string; covers?: unknown[] } => !!item && typeof item === 'object');
    }
    if (!result || typeof result !== 'object') {
      return [];
    }
    const body = result as { packages?: unknown[]; code?: string; name?: string };
    if (Array.isArray(body.packages)) {
      return body.packages.filter((item): item is { code?: string; name?: string; covers?: unknown[] } => !!item && typeof item === 'object');
    }
    return body.code && body.name ? [body] : [];
  }

  private applyPackageDrafts(drafts: Array<{ code?: string; name?: string; covers?: unknown[] }>): { packagesAdded: number; coversAdded: number } {
    let packagesAdded = 0;
    let coversAdded = 0;
    const packages = [...this.product.packages];
    for (const draft of drafts) {
      const code = String(draft.code ?? '').trim();
      const name = String(draft.name ?? '').trim();
      if (!code || !name) {
        continue;
      }
      const covers = (draft.covers ?? []).flatMap((item) => {
        const cover = this.coverFromDraft(item);
        return cover ? [cover] : [];
      });
      const index = packages.findIndex((item) => item.code.trim().toUpperCase() === code.toUpperCase());
      if (index < 0) {
        packages.push({ code, name, covers, files: [] });
        packagesAdded += 1;
        coversAdded += covers.length;
        this.togglePackage(code);
        continue;
      }
      const existing = packages[index];
      const known = new Set(existing.covers.map((item) => item.code.trim().toUpperCase()));
      const added = covers.filter((item) => !known.has(item.code.trim().toUpperCase()));
      if (!added.length) {
        continue;
      }
      packages[index] = { ...existing, covers: [...existing.covers, ...added] };
      coversAdded += added.length;
    }
    if (packagesAdded || coversAdded) {
      this.product.packages = packages;
      this.touch();
    }
    return { packagesAdded, coversAdded };
  }

  private coverFromDraft(value: unknown): ProductCover | null {
    if (!value || typeof value !== 'object') {
      return null;
    }
    const draft = value as {
      code?: string;
      isMandatory?: boolean;
      waitingPeriod?: string;
      coverageTerm?: string;
      sumInsuredMode?: string;
      premiumMode?: string;
      deductibleMode?: string;
      limits?: ProductCover['limits'];
      deductibles?: Array<{ id?: number; text?: string }>;
    };
    const code = String(draft.code ?? '').trim();
    if (!code) {
      return null;
    }
    return {
      code,
      isMandatory: !!draft.isMandatory,
      waitingPeriod: draft.waitingPeriod ?? '',
      coverageTerm: draft.coverageTerm ?? '',
      sumInsuredMode: draft.sumInsuredMode,
      premiumMode: draft.premiumMode,
      deductibleMode: draft.deductibleMode,
      deductibles: (draft.deductibles ?? [])
        .filter((item) => item && String(item.text ?? '').trim())
        .map((item) => ({ id: item.id, text: String(item.text).trim() })),
      limits: draft.limits,
    };
  }

  /** NONE | CALCULATED. Пустое значение — пакетная формула, как в диалоге PtDocker. */
  private readonly amountModeOptions = [
    { value: 'NONE', label: 'Пакетная формула' },
    { value: 'CALCULATED', label: 'Расчетное' },
  ];

  /** NONE | OPTIONAL | MANDATORY. */
  private readonly deductibleModeOptions = [
    { value: 'NONE', label: 'нет' },
    { value: 'OPTIONAL', label: 'есть необязательная' },
    { value: 'MANDATORY', label: 'есть обязательная' },
  ];

  protected sumInsuredModeLabel(mode?: string): string {
    return this.coverMode(mode) === 'CALCULATED' ? 'Расчетное' : 'Пакетная формула';
  }

  protected premiumModeLabel(mode?: string): string {
    return this.sumInsuredModeLabel(mode);
  }

  protected deductibleModeLabel(mode?: string): string {
    const normalized = this.coverMode(mode);
    if (normalized === 'OPTIONAL') {
      return 'есть необязательная';
    }
    if (normalized === 'MANDATORY') {
      return 'есть обязательная';
    }
    return 'нет';
  }

  /** Список франшиз виден только при необязательной или обязательной франшизе. */
  protected coverShowsDeductibles(mode?: string | null): boolean {
    const normalized = this.coverMode(mode);
    return normalized === 'OPTIONAL' || normalized === 'MANDATORY';
  }

  private coverMode(value: unknown): string {
    const mode = String(value ?? '').trim().toUpperCase();
    return mode || 'NONE';
  }

  private loadCoverNames(lob: string): void {
    if (!lob) {
      this.coverNames.set(new Map());
      this.lobCoverCodes = [];
      this.lobFiles = [];
      return;
    }
    this.api.lob(lob).subscribe({
      next: (line) => {
        const names = new Map<string, string>();
        const codes: string[] = [];
        for (const cover of line.mpCovers ?? []) {
          const code = cover.coverCode?.trim();
          if (!code || names.has(code)) {
            continue;
          }
          names.set(code, cover.coverName);
          codes.push(code);
        }
        this.coverNames.set(names);
        this.lobCoverCodes = codes;
        this.lobFiles = line.mpFiles ?? [];
      },
      error: () => {
        this.coverNames.set(new Map());
        this.lobCoverCodes = [];
        this.lobFiles = [];
      },
    });
  }

  /** Подпись кода покрытия: «CODE — название», как в списке при создании. */
  private coverCodeLabel(code?: string): string {
    const current = code?.trim() ?? '';
    if (!current) {
      return '';
    }
    const name = this.coverNames().get(current)?.trim();
    return name && name !== current ? `${current} — ${name}` : current;
  }

  /** Коды покрытий линии бизнеса. При правке сохранённый код остаётся в списке, даже если его уже нет в линии. */
  private coverCodeOptions(currentCode?: string): Array<string | { value: string; label: string }> {
    const codes = [...this.lobCoverCodes];
    const current = currentCode?.trim();
    if (current && !codes.includes(current)) {
      codes.push(current);
    }
    return codes.map((code) => {
      const name = this.coverNames().get(code)?.trim();
      return name && name !== code ? { value: code, label: `${code} — ${name}` } : code;
    });
  }

  protected fileRenderLabel(file: PackageFile): string {
    return file.fileRenderType || 'FORM';
  }

  protected readonly waitingTypes = ['RANGE', 'LIST', 'NEXT_MONTH'];
  protected readonly termTypes = ['RANGE', 'LIST'];
  protected readonly resetPolicies = ['YEARLY', 'MONTHLY'];
  protected readonly celGroups = [
    { ruleType: 'PRE_QUOTE_VALIDATION', title: 'PRE QUOTE' },
    { ruleType: 'POST_QUOTE_VALIDATION', title: 'POST QUOTE' },
    { ruleType: 'PRE_SAVE_VALIDATION', title: 'PRE SAVE' },
    { ruleType: 'UNDERWRITING', title: 'UNDERWRITING' },
  ];

  protected validatorTypeLabel(code: string): string {
    return ({
      RANGE: 'Допустимый диапазон',
      LIST: 'Список возможных значений',
      NEXT_MONTH: '1 число следующего месяца',
    } as Record<string, string>)[code] ?? code;
  }

  protected waitingHelp(code: string | undefined): string {
    if (code === 'LIST') {
      return 'Список возможных значений через запятую. Формат ISO 8601, например P14D — 14 дней, P2M — 2 месяца, P1Y — 1 год.';
    }
    if (code === 'RANGE') {
      return 'Минимальное и максимальное количество дней между датой выпуска договора и датой начала действия. Формат ISO 8601, например P5D-P365D.';
    }
    if (code === 'NEXT_MONTH') {
      return 'Договор начнет действовать с 1 числа следующего месяца.';
    }
    return '';
  }

  protected termHelp(code: string | undefined): string {
    if (code === 'LIST') {
      return 'Список возможных значений через запятую. Формат ISO 8601, например P14D — 14 дней, P2M — 2 месяца, P1Y — 1 год.';
    }
    if (code === 'RANGE') {
      return 'Минимальный и максимальный срок действия договора. Пример: P5D–P365D — договор может действовать от 5 до 365 дней.';
    }
    return '';
  }

  protected celRules(ruleType: string): ProductCelRule[] {
    return (this.product.celRules ?? [])
      .filter((rule) => rule.ruleType === ruleType)
      .sort((left, right) => (left.priority ?? 100) - (right.priority ?? 100));
  }

  protected addCelRule(ruleType: string): void {
    if (!this.product.code?.trim()) {
      this.snack.open('Сначала укажите код продукта', 'Закрыть', { duration: 3000 });
      return;
    }
    this.openCelRule({
      ruleType,
      priority: 100,
      code: '',
      name: '',
      llmText: '',
      message: '',
      expression: '',
      scopeType: 'PRODUCT',
      scopeCode: this.product.code,
    }, (rule) => {
      this.product.celRules = [...(this.product.celRules ?? []), rule];
    });
  }

  protected editCelRule(rule: ProductCelRule): void {
    this.openCelRule({
      ...rule,
      scopeType: rule.scopeType || 'PRODUCT',
      scopeCode: rule.scopeCode || this.product.code,
    }, (updated) => {
      this.product.celRules = (this.product.celRules ?? []).map((item) => item.id === updated.id ? updated : item);
    });
  }

  protected deleteCelRule(rule: ProductCelRule): void {
    if (rule.id == null) {
      this.product.celRules = (this.product.celRules ?? []).filter((item) => item !== rule);
      return;
    }
    if (!confirm(`Деактивировать правило «${rule.name}» (${rule.code})?`)) {
      return;
    }
    this.rules.delete(rule.id).subscribe({
      next: () => {
        this.product.celRules = (this.product.celRules ?? []).filter((item) => item.id !== rule.id);
        this.snack.open('Правило деактивировано', 'Закрыть', { duration: 2000 });
      },
      error: (error: unknown) => this.fail(error, 'Не удалось деактивировать правило'),
    });
  }

  private openCelRule(rule: ProductCelRule, apply: (rule: ProductCelRule) => void): void {
    this.dialog.open(ProductRuleDialogComponent, {
      width: '640px',
      data: {
        rule,
        productId: this.product.id,
        productCode: this.product.code,
        versionNo: this.product.versionNo,
      },
    }).afterClosed().subscribe((result?: ProductCelRule) => {
      if (!result) {
        return;
      }
      apply(result);
    });
  }

  protected addValidator(kind: 'quote' | 'save'): void {
    this.dialog.open(FieldsDialogComponent, {
      width: '520px',
      data: {
        title: kind === 'quote' ? 'Проверка котировки' : 'Проверка сохранения',
        fields: [
          { key: 'keyLeft', label: 'Левый ключ' },
          { key: 'ruleType', label: 'Правило' },
          { key: 'valueRight', label: 'Значение' },
          { key: 'dataType', label: 'Тип данных' },
          { key: 'errorText', label: 'Текст ошибки' },
        ],
        value: { ruleType: 'NOT_NULL', dataType: 'STRING' },
      },
    }).afterClosed().subscribe((result) => {
      if (!result) {
        return;
      }
      const list = kind === 'quote' ? this.product.quoteValidator : this.product.saveValidator;
      const row: QuoteValidator = {
        lineNr: list.length + 1,
        keyLeft: String(result['keyLeft'] ?? ''),
        ruleType: String(result['ruleType'] ?? ''),
        valueRight: String(result['valueRight'] ?? ''),
        dataType: String(result['dataType'] ?? ''),
        errorText: String(result['errorText'] ?? ''),
        validatorType: kind === 'quote' ? 'QUOTE' : 'SAVE',
      };
      if (kind === 'quote') {
        this.product.quoteValidator = [...list, row];
      } else {
        this.product.saveValidator = [...list, row];
      }
      this.touch();
    });
  }

  protected deleteValidator(kind: 'quote' | 'save', index: number): void {
    if (kind === 'quote') {
      this.product.quoteValidator = this.product.quoteValidator.filter((_, item) => item !== index);
    } else {
      this.product.saveValidator = this.product.saveValidator.filter((_, item) => item !== index);
    }
    this.touch();
  }

  protected editSchemaVar(variable: PolicyVar): void {
    if (!this.canMutateSchema()) {
      return;
    }
    this.dialog.open(SchemaVarDialogComponent, {
      width: '560px',
      data: { variable: { ...variable } },
    }).afterClosed().subscribe((result?: PolicyVar) => {
      if (!result || this.product.id == null) {
        return;
      }
      this.api.updateProductVar(this.product.id, this.product.versionNo, variable.varCode, result, this.product.lockVersion).subscribe({
        next: (saved) => this.applySchema(saved, 'Переменная обновлена'),
        error: (error: unknown) => this.fail(error, 'Не удалось обновить переменную'),
      });
    });
  }

  protected toggleSchemaFlag(event: { variable: PolicyVar; field: 'isOptional' | 'isTarifFactor' }): void {
    if (!this.canMutateSchema() || this.product.id == null) {
      return;
    }
    const next = { ...event.variable, [event.field]: !event.variable[event.field] };
    this.api.updateProductVar(this.product.id, this.product.versionNo, event.variable.varCode, next, this.product.lockVersion).subscribe({
      next: (saved) => this.applySchema(saved),
      error: (error: unknown) => this.fail(error, 'Не удалось обновить переменную'),
    });
  }

  protected deleteSchemaVar(variable: PolicyVar): void {
    if (!this.canMutateSchema() || this.product.id == null) {
      return;
    }
    this.api.deleteProductVar(this.product.id, this.product.versionNo, variable.varCode, this.product.lockVersion).subscribe({
      next: (saved) => this.applySchema(saved, 'Переменная скрыта'),
      error: (error: unknown) => this.fail(error, 'Не удалось удалить переменную'),
    });
  }

  protected restoreSchemaVar(variable: PolicyVar): void {
    if (!this.canMutateSchema() || this.product.id == null) {
      return;
    }
    this.api.updateProductVar(this.product.id, this.product.versionNo, variable.varCode, { ...variable, isDeleted: false }, this.product.lockVersion).subscribe({
      next: (saved) => this.applySchema(saved, 'Переменная возвращена'),
      error: (error: unknown) => this.fail(error, 'Не удалось вернуть переменную'),
    });
  }

  private canMutateSchema(): boolean {
    if (this.locked) {
      return false;
    }
    if (this.dirty()) {
      this.snack.open('Сначала сохраните изменения продукта', 'Закрыть', { duration: 2500 });
      return false;
    }
    return this.product.id != null;
  }

  private applySchema(saved: ProductVersion, message?: string): void {
    this.product = normalizeProduct(saved);
    this.dirty.set(false);
    if (message) {
      this.snack.open(message, 'Закрыть', { duration: 2000 });
    }
  }

  protected loadDocs(): void {
    if (this.product.id == null) {
      return;
    }
    this.api.documentation(this.product.id, this.product.versionNo).subscribe({
      next: (doc) => {
        const markdown = doc.markdown ?? '';
        const html = marked.parse(markdown, { async: false }) as string;
        this.documentationMarkdown = markdown;
        this.documentationLoaded = true;
        this.documentationHtml = markdown.trim() ? this.sanitizer.bypassSecurityTrustHtml(html) : null;
      },
      error: (error: unknown) => this.fail(error, 'Документация недоступна'),
    });
  }

  protected async downloadDocsPdf(): Promise<void> {
    const element = this.docPdf()?.nativeElement;
    if (!element || !this.documentationMarkdown.trim()) {
      return;
    }
    const fileName = `product_${this.product.code || this.product.id}_v${this.product.versionNo}.pdf`;
    const html2pdf = (await import('html2pdf.js')).default;
    await html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: fileName,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      })
      .from(element)
      .save();
  }

  protected downloadApiYaml(): void {
    if (this.downloadingApi || this.product.id == null) {
      return;
    }
    this.downloadingApi = true;
    forkJoin({
      quote: this.api.exampleQuote(this.product.id, this.product.versionNo),
      save: this.api.exampleSave(this.product.id, this.product.versionNo),
    }).subscribe({
      next: ({ quote, save }) => {
        this.downloadingApi = false;
        const yaml = buildProductSalesOpenApiYaml({
          serverUrl: window.location.origin,
          tenantCode: this.tenant.code(),
          productCode: this.product.code || String(this.product.id),
          productName: this.product.name || this.product.code || 'Product',
          versionNo: this.product.versionNo,
          quoteDocument: parseJsonDocument(quote),
          saveDocument: parseJsonDocument(save),
        });
        const blob = new Blob([yaml], { type: 'application/yaml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `api_${this.product.code || this.product.id}_v${this.product.versionNo}.yaml`;
        link.click();
        URL.revokeObjectURL(url);
        this.snack.open('api.yaml сохранён', 'Закрыть', { duration: 2000 });
      },
      error: (error: unknown) => {
        this.downloadingApi = false;
        this.fail(error, 'Не удалось получить примеры quote/save');
      },
    });
  }

  protected loadExample(): void {
    if (this.product.id == null) {
      return;
    }
    this.api.testRequest(this.product.id, this.product.versionNo, this.exampleType).subscribe({
      next: (text) => { this.exampleRequest = prettyJson(text); },
      error: (error: unknown) => this.fail(error, 'Пример недоступен'),
    });
  }

  protected replaceExample(): void {
    if (this.replacingExample || this.product.id == null) {
      return;
    }
    const id = this.product.id;
    const versionNo = this.product.versionNo;
    const kind = this.exampleType;
    this.replacingExample = true;
    this.api.deleteTestRequest(id, versionNo, kind).pipe(
      switchMap(() => this.api.testRequest(id, versionNo, kind)),
    ).subscribe({
      next: (text) => {
        this.replacingExample = false;
        this.exampleRequest = prettyJson(text);
        this.exampleResponse = '';
        this.snack.open('Пример заменён', 'Закрыть', { duration: 2000 });
      },
      error: (error: unknown) => {
        this.replacingExample = false;
        this.fail(error, 'Не удалось заменить пример');
      },
    });
  }

  protected executeExample(): void {
    const body = this.parseExample();
    if (!body) {
      return;
    }
    this.api.executeTestRequest(this.exampleType, body).subscribe({
      next: (text) => { this.exampleResponse = prettyJson(text); },
      error: (error: unknown) => { this.exampleResponse = exampleErrorText(error); },
    });
  }

  protected saveExample(): void {
    if (this.product.id == null) {
      return;
    }
    const body = this.parseExample();
    if (!body) {
      return;
    }
    this.api.saveTestRequest(this.product.id, this.product.versionNo, this.exampleType, body).subscribe({
      next: () => this.snack.open('Сохранено', 'Закрыть', { duration: 2000 }),
      error: (error: unknown) => this.fail(error, 'Не удалось сохранить пример'),
    });
  }

  private parseExample(): unknown | null {
    const json = this.exampleRequest.trim();
    if (!json) {
      this.snack.open('Запрос пуст', 'Закрыть', { duration: 2500 });
      return null;
    }
    try {
      return JSON.parse(json) as unknown;
    } catch {
      this.snack.open('Запрос не является JSON', 'Закрыть', { duration: 2500 });
      return null;
    }
  }

  private openVersion(saved: ProductVersion): void {
    this.snack.open('Версия обновлена', 'Закрыть', { duration: 2000 });
    if (saved.id != null) {
      void this.router.navigate(['/products', saved.id, 'versions', saved.versionNo]);
      this.product = normalizeProduct(saved);
      this.dirty.set(false);
    }
  }

  private fail(error: unknown, fallback: string): void {
    this.snack.open(bffErrorMessage(error, fallback), 'Закрыть', { duration: 3500 });
  }
}

function parseJsonDocument(text: string): unknown {
  try {
    return JSON.parse(text || '{}') as unknown;
  } catch {
    return {};
  }
}

function prettyJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function exampleErrorText(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (typeof error.error === 'string' && error.error.trim()) {
      return prettyJson(error.error);
    }
    if (error.error && typeof error.error === 'object') {
      return JSON.stringify(error.error, null, 2);
    }
  }
  return bffErrorMessage(error, 'Запрос не выполнен');
}
