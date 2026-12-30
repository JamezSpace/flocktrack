import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Identity } from '../models/identity.model';
import { firstValueFrom } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class IdentityApi {
  private http = inject(HttpClient);

  get(): Promise<Identity> {
    return firstValueFrom(this.http.get<Identity>('/api/identity/me'));
  }

  activate() {
    return firstValueFrom(this.http.post<{ id: string; status: 'active' }>('/api/identity/activate', {}));
  }
}
