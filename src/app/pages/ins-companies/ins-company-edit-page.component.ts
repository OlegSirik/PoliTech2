import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { bffErrorMessage } from '../../core/bff/bff-error';
import { CatalogApiService } from '../../core/api/catalog-api.service';
import { InsuranceCompany } from '../../core/api/catalog.models';
import { PageHeaderComponent } from '../../shared/ui/page-header/page-header.component';

function emptyCompany(): InsuranceCompany {
  return { code: '', name: '', status: 'active' };
}

@Component({
  selector: 'pt-ins-company-edit-page',
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSnackBarModule,
    PageHeaderComponent,
  ],
  templateUrl: './ins-company-edit-page.component.html',
  styleUrl: '../catalog/sheet.scss',
  styles: `
    .wide { grid-column: 1 / -1; }
    .stamp-upload { display: flex; align-items: center; gap: 12px; min-height: 56px; }
    .stamp-preview { display: block; margin-top: 8px; height: auto; max-width: 100%; }
  `,
})
export class InsCompanyEditPageComponent implements OnInit, OnDestroy {
  private readonly api = inject(CatalogApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly sanitizer = inject(DomSanitizer);

  /** Выбранный файл печати: в pt_files попадает при сохранении карточки. */
  private pendingStampFile: File | null = null;
  private stampObjectUrl: string | null = null;

  protected readonly saving = signal(false);
  protected readonly dirty = signal(false);
  protected readonly isNew = signal(true);
  protected company: InsuranceCompany = emptyCompany();
  protected stampPreviewUrl: SafeUrl | null = null;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id || id === 'new') {
      this.isNew.set(true);
      this.company = emptyCompany();
      return;
    }
    this.isNew.set(false);
    this.api.insuranceCompany(Number(id)).subscribe({
      next: (company) => {
        this.company = { status: 'active', ...company };
        this.company.stampFileId = this.toIntOrNull(this.company.stampFileId);
        this.loadStampPreview(this.company.stampFileId);
      },
      error: (error: unknown) => this.snack.open(bffErrorMessage(error, 'Компания не найдена'), 'Закрыть', { duration: 3000 }),
    });
  }

  ngOnDestroy(): void {
    this.clearStampPreview();
  }

  protected touch(): void {
    this.dirty.set(true);
  }

  protected back(): void {
    void this.router.navigate(['/ins-companies']);
  }

  protected save(): void {
    const code = this.company.code?.trim() ?? '';
    const name = this.company.name?.trim() ?? '';
    if (!code || !name) {
      this.snack.open('Укажите код и название', 'Закрыть', { duration: 2500 });
      return;
    }
    this.company.code = code;
    this.company.name = name;
    this.company.stampFileId = this.toIntOrNull(this.company.stampFileId);
    this.saving.set(true);
    const pending = this.pendingStampFile;
    const request = pending
      ? this.api.uploadFile(pending).pipe(
          switchMap((response) => {
            const fileId = typeof response.id === 'string' ? Number.parseInt(response.id, 10) : Number(response.id);
            if (!Number.isFinite(fileId)) {
              throw new Error('Файл сохранён без id');
            }
            this.company.stampFileId = fileId;
            this.pendingStampFile = null;
            return this.persistCompany();
          }),
        )
      : this.persistCompany();
    request.subscribe({
      next: (saved) => {
        this.company = { status: 'active', ...saved };
        this.company.stampFileId = this.toIntOrNull(this.company.stampFileId);
        this.isNew.set(false);
        this.dirty.set(false);
        this.saving.set(false);
        this.snack.open('Сохранено', 'Закрыть', { duration: 2000 });
        if (saved.id != null && this.route.snapshot.paramMap.get('id') !== String(saved.id)) {
          void this.router.navigate(['/ins-companies', saved.id], { replaceUrl: true });
        }
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.snack.open(this.saveErrorMessage(error), 'Закрыть', { duration: 4000 });
      },
    });
  }

  protected onStampSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.snack.open('Выберите изображение', 'Закрыть', { duration: 2000 });
      return;
    }
    this.pendingStampFile = file;
    this.setStampPreview(URL.createObjectURL(file));
    this.touch();
  }

  private persistCompany(): Observable<InsuranceCompany> {
    if (this.isNew() || this.company.id == null) {
      return this.api.createInsuranceCompany(this.company);
    }
    return this.api.updateInsuranceCompany(this.company.id, this.company);
  }

  private loadStampPreview(fileId: number | null | undefined): void {
    if (fileId == null) {
      return;
    }
    this.api.downloadFile(fileId).subscribe({
      next: ({ blob }) => this.setStampPreview(URL.createObjectURL(blob)),
      error: (error: unknown) => this.snack.open(bffErrorMessage(error, 'Не удалось загрузить печать'), 'Закрыть', { duration: 3000 }),
    });
  }

  private setStampPreview(url: string): void {
    this.clearStampPreview();
    this.stampObjectUrl = url;
    this.stampPreviewUrl = this.sanitizer.bypassSecurityTrustUrl(url);
  }

  private clearStampPreview(): void {
    if (this.stampObjectUrl) {
      URL.revokeObjectURL(this.stampObjectUrl);
      this.stampObjectUrl = null;
    }
    this.stampPreviewUrl = null;
  }

  private toIntOrNull(value: unknown): number | null {
    if (value === '' || value == null) {
      return null;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
  }

  private saveErrorMessage(error: unknown): string {
    if (error instanceof Error && !(error instanceof HttpErrorResponse) && error.message) {
      return error.message;
    }
    return bffErrorMessage(error, 'Не удалось сохранить компанию');
  }
}
