import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class UpstreamService {
  private readonly http = inject(HttpClient);

  get<T>(path: string, query?: Record<string, string | number | null | undefined>): Observable<T> {
    return this.http.get<T>(this.url(path), { params: this.params(query) });
  }

  getText(path: string): Observable<string> {
    return this.http.get(this.url(path), { responseType: 'text' });
  }

  getBlob(path: string): Observable<Blob> {
    return this.http.get(this.url(path), { responseType: 'blob' });
  }

  getBlobResponse(path: string): Observable<HttpResponse<Blob>> {
    return this.http.get(this.url(path), { responseType: 'blob', observe: 'response' });
  }

  post<T>(path: string, body: unknown, headers?: Record<string, string>): Observable<T> {
    return this.http.post<T>(this.url(path), body ?? {}, { headers });
  }

  postResponse<T>(path: string, body: unknown, headers?: Record<string, string>): Observable<HttpResponse<T>> {
    return this.http.post<T>(this.url(path), body ?? {}, { headers, observe: 'response' });
  }

  postFormData<T>(path: string, body: FormData): Observable<T> {
    return this.http.post<T>(this.url(path), body);
  }

  postText(path: string, body: unknown): Observable<string> {
    return this.http.post(this.url(path), body ?? {}, { responseType: 'text' });
  }

  put<T>(path: string, body: unknown, headers?: Record<string, string>): Observable<T> {
    return this.http.put<T>(this.url(path), body ?? {}, { headers });
  }

  delete<T>(path: string, body?: unknown, headers?: Record<string, string>): Observable<T> {
    return this.http.request<T>('DELETE', this.url(path), { body, headers });
  }

  deleteText(path: string): Observable<string> {
    return this.http.delete(this.url(path), { responseType: 'text' });
  }

  private url(path: string): string {
    return `/bff/upstream/${path.replace(/^\/+/, '')}`;
  }

  private params(query?: Record<string, string | number | null | undefined>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value != null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }
}
