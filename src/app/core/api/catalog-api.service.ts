import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { HttpResponse } from '@angular/common/http';
import {
  CalculatorDocument,
  CalculatorTemplate,
  CoefficientDataRow,
  AddonPricelist,
  AddonProvider,
  InsuranceCompany,
  Partner,
  PartnerCommission,
  PartnerMember,
  PartnerProduct,
  LobDocument,
  LobExtensionAttributeRequest,
  LobSummary,
  LobVar,
  RefFileType,
  PolicyForm,
  PolicyVar,
  ProductCover,
  ProductPackage,
  ProductSummary,
  ProductVersion,
  RefFileRenderType,
} from './catalog.models';
import { UpstreamService } from './upstream.service';

@Injectable({ providedIn: 'root' })
export class CatalogApiService {
  private readonly api = inject(UpstreamService);

  lobs(): Observable<LobSummary[]> {
    return this.api.get<LobSummary[]>('admin/lobs');
  }

  lob(id: string | number): Observable<LobDocument> {
    return this.api.get<LobDocument>(`admin/lobs/${encodeURIComponent(String(id))}`);
  }

  createLob(body: LobDocument): Observable<LobDocument> {
    return this.api.post<LobDocument>('admin/lobs', body);
  }

  updateLob(id: number, body: LobDocument): Observable<LobDocument> {
    return this.api.put<LobDocument>(`admin/lobs/${id}`, body, ifMatchHeader(body.lockVersion));
  }

  deleteLob(id: number): Observable<void> {
    return this.api.delete<void>(`admin/lobs/${id}`);
  }

  createExtensionAttribute(
    lobId: number,
    body: LobExtensionAttributeRequest,
    lockVersion: number | null | undefined,
  ): Observable<{ variable: LobVar; lockVersion: number | null }> {
    return this.api.postResponse<LobVar>(
      `admin/lobs/${lobId}/attributes`,
      body,
      ifMatchHeader(lockVersion),
    ).pipe(map((response: HttpResponse<LobVar>) => ({
      variable: response.body as LobVar,
      lockVersion: lockFromEtag(response.headers.get('ETag')),
    })));
  }

  listFileTypes(): Observable<RefFileType[]> {
    return this.api.get<RefFileType[]>('admin/ref-file-types');
  }

  lobExample(code: string): Observable<string> {
    return this.api.getText(`admin/lobs/${encodeURIComponent(code)}/example`);
  }

  assistLob(code: string, userMessage: string, taskType: string): Observable<{ success: boolean; result?: unknown; warnings?: string[]; errors?: string[] }> {
    return this.api.post(`admin/lobs/${encodeURIComponent(code)}/llm/assist`, { taskType, userMessage, lobCode: code });
  }

  products(insComp?: number | null): Observable<ProductSummary[]> {
    return this.api.get<ProductSummary[]>('admin/products', { insComp });
  }

  product(id: number, versionNo: number): Observable<ProductVersion> {
    return this.api.get<ProductVersion>(`admin/products/${id}/versions/${versionNo}`);
  }

  assistProduct(productId: number, versionNo: number, userMessage: string, taskType: string): Observable<{ success?: boolean; result?: unknown; warnings?: string[]; errors?: string[] }> {
    return this.api.post(`admin/products/${productId}/versions/${versionNo}/llm/assist`, { taskType, userMessage, productId, versionNo });
  }

  createProduct(body: ProductVersion): Observable<ProductVersion> {
    return this.api.post<ProductVersion>('admin/products', body);
  }

  updateProduct(id: number, versionNo: number, body: ProductVersion): Observable<ProductVersion> {
    return this.api.put<ProductVersion>(
      `admin/products/${id}/versions/${versionNo}`,
      body,
      ifMatchHeader(body.lockVersion),
    );
  }

  updateProductPackage(
    id: number,
    versionNo: number,
    packageCode: string,
    body: ProductPackage,
    lockVersion?: number | null,
  ): Observable<ProductVersion> {
    return this.api.put<ProductVersion>(
      `admin/products/${id}/versions/${versionNo}/packages/${encodeURIComponent(packageCode)}`,
      body,
      ifMatchHeader(lockVersion),
    );
  }

  addProductCover(
    id: number,
    versionNo: number,
    packageCode: string,
    body: ProductCover,
    lockVersion?: number | null,
  ): Observable<ProductVersion> {
    return this.api.post<ProductVersion>(
      `admin/products/${id}/versions/${versionNo}/packages/${encodeURIComponent(packageCode)}/covers`,
      body,
      ifMatchHeader(lockVersion),
    );
  }

  updateProductCover(
    id: number,
    versionNo: number,
    packageCode: string,
    coverCode: string,
    body: ProductCover,
    lockVersion?: number | null,
  ): Observable<ProductVersion> {
    return this.api.put<ProductVersion>(
      `admin/products/${id}/versions/${versionNo}/packages/${encodeURIComponent(packageCode)}/covers/${encodeURIComponent(coverCode)}`,
      body,
      ifMatchHeader(lockVersion),
    );
  }

  deleteProductCover(
    id: number,
    versionNo: number,
    packageCode: string,
    coverCode: string,
    lockVersion?: number | null,
  ): Observable<ProductVersion> {
    return this.api.delete<ProductVersion>(
      `admin/products/${id}/versions/${versionNo}/packages/${encodeURIComponent(packageCode)}/covers/${encodeURIComponent(coverCode)}`,
      undefined,
      ifMatchHeader(lockVersion),
    );
  }

  updateProductVar(
    id: number,
    versionNo: number,
    varCode: string,
    body: PolicyVar,
    lockVersion?: number | null,
  ): Observable<ProductVersion> {
    return this.api.put<ProductVersion>(
      `admin/products/${id}/versions/${versionNo}/vars/${encodeURIComponent(varCode)}`,
      body,
      ifMatchHeader(lockVersion),
    );
  }

  deleteProductVar(
    id: number,
    versionNo: number,
    varCode: string,
    lockVersion?: number | null,
  ): Observable<ProductVersion> {
    return this.api.delete<ProductVersion>(
      `admin/products/${id}/versions/${versionNo}/vars/${encodeURIComponent(varCode)}`,
      undefined,
      ifMatchHeader(lockVersion),
    );
  }

  deleteProduct(id: number): Observable<void> {
    return this.api.delete<void>(`admin/products/${id}`);
  }

  deleteProductVersion(id: number, versionNo: number, lockVersion?: number | null): Observable<void> {
    return this.api.delete<void>(
      `admin/products/${id}/versions/${versionNo}`,
      undefined,
      ifMatchHeader(lockVersion),
    );
  }

  publishProduct(id: number, versionNo: number, lockVersion?: number | null): Observable<ProductVersion> {
    return this.api.post<ProductVersion>(
      `admin/products/${id}/versions/${versionNo}/cmd/publish`,
      {},
      ifMatchHeader(lockVersion),
    );
  }

  createProductVersion(id: number, versionNo: number): Observable<ProductVersion> {
    return this.api.post<ProductVersion>(`admin/products/${id}/versions/${versionNo}/cmd/create`, {});
  }

  exampleQuote(id: number, versionNo: number): Observable<string> {
    return this.api.getText(`admin/products/${id}/versions/${versionNo}/example_quote`);
  }

  exampleSave(id: number, versionNo: number): Observable<string> {
    return this.api.getText(`admin/products/${id}/versions/${versionNo}/example_save`);
  }

  testRequest(id: number, versionNo: number, kind: 'quote' | 'policy'): Observable<string> {
    return this.api.getText(`admin/text/${kind}/${id}/${versionNo}`);
  }

  deleteTestRequest(id: number, versionNo: number, kind: 'quote' | 'policy'): Observable<void> {
    return this.api.deleteText(`admin/text/${kind}/${id}/${versionNo}`).pipe(map(() => undefined));
  }

  saveTestRequest(id: number, versionNo: number, kind: 'quote' | 'policy', body: unknown): Observable<string> {
    return this.api.postText(`admin/text/${kind}/${id}/${versionNo}`, body);
  }

  executeTestRequest(kind: 'quote' | 'policy', body: unknown): Observable<string> {
    const path = kind === 'quote' ? 'sales/quotes' : 'sales/policies';
    return this.api.postText(path, body);
  }

  documentation(id: number, versionNo: number): Observable<{ markdown?: string }> {
    return this.api.get(`admin/products/${id}/versions/${versionNo}/documentation`);
  }

  insuranceCompanies(): Observable<InsuranceCompany[]> {
    return this.api.get<InsuranceCompany[]>('admin/insCompanies');
  }

  insuranceCompany(id: number): Observable<InsuranceCompany> {
    return this.api.get<InsuranceCompany>(`admin/insCompanies/${id}`);
  }

  createInsuranceCompany(body: InsuranceCompany): Observable<InsuranceCompany> {
    return this.api.post<InsuranceCompany>('admin/insCompanies', body);
  }

  updateInsuranceCompany(id: number, body: InsuranceCompany): Observable<InsuranceCompany> {
    return this.api.put<InsuranceCompany>(`admin/insCompanies/${id}`, body);
  }

  policyForms(): Observable<PolicyForm[]> {
    return this.api.get<PolicyForm[]>('admin/policy-forms');
  }

  calculator(productId: string | number, versionNo: string | number, packageNo: string): Observable<CalculatorDocument> {
    return this.api.get(`admin/calculators/products/${productId}/versions/${versionNo}/packages/${encodeURIComponent(packageNo)}`);
  }

  createCalculator(productId: string | number, versionNo: string | number, packageNo: string, templateId?: number | null): Observable<CalculatorDocument> {
    return this.api.post(`admin/calculators/products/${productId}/versions/${versionNo}/packages/${encodeURIComponent(packageNo)}`, {
      productId: String(productId),
      versionNo: String(versionNo),
      packageNo,
      templateId: templateId ?? null,
    });
  }

  updateCalculator(calculator: CalculatorDocument): Observable<CalculatorDocument> {
    return this.api.put(
      `admin/calculators/products/${calculator.productId}/versions/${calculator.versionNo}/packages/${encodeURIComponent(calculator.packageNo)}`,
      calculator,
    );
  }

  deleteCalculator(productId: string | number, versionNo: string | number, packageNo: string): Observable<void> {
    return this.api.delete<void>(
      `admin/calculators/products/${productId}/versions/${versionNo}/packages/${encodeURIComponent(packageNo)}`,
    );
  }

  assistCalculator(productId: string | number, versionNo: string | number, packageNo: string, userMessage: string): Observable<{ success?: boolean; calculator?: CalculatorDocument; message?: string }> {
    return this.api.post(
      `admin/calculators/products/${productId}/versions/${versionNo}/packages/${encodeURIComponent(packageNo)}/llm/assist`,
      { taskType: 'CALCULATOR', userMessage, productId, versionNo, packageNo },
    );
  }

  templates(lob: string): Observable<CalculatorTemplate[]> {
    return this.api.get<CalculatorTemplate[]>('admin/calculators/templates', { lob });
  }

  createTemplate(lobCode: string, calculatorId: number): Observable<CalculatorTemplate> {
    return this.api.post('admin/calculators/templates', { lobCode, calculatorId });
  }

  renameTemplate(id: number, templateName: string): Observable<CalculatorTemplate> {
    return this.api.put(`admin/calculators/templates/${id}`, { templateName });
  }

  deleteTemplate(id: number): Observable<void> {
    return this.api.delete(`admin/calculators/templates/${id}`);
  }

  coefficientData(calculatorId: string | number, code: string): Observable<CoefficientDataRow[]> {
    return this.api.get(`admin/calculators/${calculatorId}/coefficients/${encodeURIComponent(code)}`);
  }

  saveCoefficientData(calculatorId: string | number, code: string, rows: CoefficientDataRow[]): Observable<CoefficientDataRow[]> {
    return this.api.put(`admin/calculators/${calculatorId}/coefficients/${encodeURIComponent(code)}`, rows);
  }

  coefficientSql(calculatorId: string | number, code: string): Observable<string> {
    return this.api.getText(`admin/calculators/${calculatorId}/coefficients/${encodeURIComponent(code)}/SQL`);
  }

  addonProviders(): Observable<AddonProvider[]> {
    return this.api.get<AddonProvider[]>('admin/addon/providers');
  }

  addonProvider(id: number): Observable<AddonProvider> {
    return this.api.get<AddonProvider>(`admin/addon/providers/${id}`);
  }

  createAddonProvider(body: AddonProvider): Observable<AddonProvider> {
    return this.api.post<AddonProvider>('admin/addon/providers', body);
  }

  updateAddonProvider(id: number, body: AddonProvider): Observable<AddonProvider> {
    return this.api.put<AddonProvider>(`admin/addon/providers/${id}`, body);
  }

  suspendAddonProvider(id: number): Observable<void> {
    return this.api.delete<void>(`admin/addon/providers/${id}`);
  }

  addonPricelists(providerId?: number): Observable<AddonPricelist[]> {
    return this.api.get<AddonPricelist[]>('admin/addon/pricelists', { spId: providerId });
  }

  addonPricelist(id: number): Observable<AddonPricelist> {
    return this.api.get<AddonPricelist>(`admin/addon/pricelists/${id}`);
  }

  createAddonPricelist(body: AddonPricelist): Observable<AddonPricelist> {
    return this.api.post<AddonPricelist>('admin/addon/pricelists', body);
  }

  updateAddonPricelist(id: number, body: AddonPricelist): Observable<AddonPricelist> {
    return this.api.put<AddonPricelist>(`admin/addon/pricelists/${id}`, body);
  }

  deleteAddonPricelist(id: number): Observable<void> {
    return this.api.delete<void>(`admin/addon/pricelists/${id}`);
  }

  partners(): Observable<Partner[]> {
    return this.api.get<Partner[]>('admin/clients');
  }

  partner(id: number): Observable<Partner> {
    return this.api.get<Partner>(`admin/clients/${id}`);
  }

  createPartner(body: Partner): Observable<Partner> {
    return this.api.post<Partner>('admin/clients', body);
  }

  updatePartner(id: number, body: Partner): Observable<Partner> {
    return this.api.put<Partner>(`admin/clients/${id}`, body);
  }

  partnerProducts(id: number): Observable<PartnerProduct[]> {
    return this.api.get<PartnerProduct[]>(`admin/clients/${id}/products`);
  }

  grantPartnerProduct(id: number, body: PartnerProduct): Observable<PartnerProduct> {
    return this.api.post<PartnerProduct>(`admin/clients/${id}/products`, body);
  }

  revokePartnerProduct(id: number, grantId: number): Observable<void> {
    return this.api.delete<void>(`admin/clients/${id}/products/${grantId}`);
  }

  partnerMembers(id: number, role: string): Observable<PartnerMember[]> {
    return this.api.get<PartnerMember[]>(`admin/clients/${id}/members`, { role });
  }

  addPartnerMember(id: number, body: { role: string; userLogin: string }): Observable<PartnerMember> {
    return this.api.post<PartnerMember>(`admin/clients/${id}/members`, body);
  }

  deletePartnerMember(id: number, memberId: number): Observable<void> {
    return this.api.delete<void>(`admin/clients/${id}/members/${memberId}`);
  }

  partnerCommissions(accountId: number, productId: number): Observable<PartnerCommission[]> {
    return this.api.get<PartnerCommission[]>('admin/commissions/configurations', { accountId, productId });
  }

  partnerCommission(id: number): Observable<PartnerCommission> {
    return this.api.get<PartnerCommission>(`admin/commissions/configurations/${id}`);
  }

  createPartnerCommission(body: PartnerCommission): Observable<PartnerCommission> {
    return this.api.post<PartnerCommission>('admin/commissions/configurations', body);
  }

  updatePartnerCommission(id: number, body: PartnerCommission): Observable<PartnerCommission> {
    return this.api.put<PartnerCommission>(`admin/commissions/configurations/${id}`, body);
  }

  deletePartnerCommission(id: number): Observable<void> {
    return this.api.delete<void>(`admin/commissions/configurations/${id}`);
  }

  listFileRenderTypes(): Observable<RefFileRenderType[]> {
    return this.api.get<RefFileRenderType[]>('admin/ref-file-render-types');
  }

  uploadFile(file: File): Observable<{ id: string | number }> {
    const form = new FormData();
    form.append('file', file);
    return this.api.postFormData<{ id: string | number }>('admin/files', form);
  }

  downloadFile(fileId: number | string): Observable<{ blob: Blob; filename: string }> {
    return this.api.getBlobResponse(`admin/files/${encodeURIComponent(String(fileId))}`).pipe(
      map((response) => {
        let filename = 'download';
        const header = response.headers.get('Content-Disposition');
        const match = header?.match(/filename="?([^"]+)"?/);
        if (match?.[1]) {
          filename = match[1];
        }
        return { blob: response.body ?? new Blob(), filename };
      }),
    );
  }
}

function ifMatchHeader(lockVersion: number | null | undefined): Record<string, string> {
  const version = lockVersion == null || !Number.isFinite(Number(lockVersion)) ? 0 : Number(lockVersion);
  return { 'If-Match': `"${version}"` };
}

function lockFromEtag(etag: string | null): number | null {
  if (!etag) {
    return null;
  }
  const match = etag.match(/(\d+)/);
  return match ? Number(match[1]) : null;
}
