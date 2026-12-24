import { Injectable } from '@angular/core';

export interface GuestSession {
  code: string;
  name: string;
  token: string;
}

const KEY = 'solta-a-voz.session';

/** Sessão do Convidado no aparelho. Sem localStorage (modo privado) só não lembra. */
@Injectable({ providedIn: 'root' })
export class GuestSessionService {
  load(): GuestSession | null {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      const valid = [value?.code, value?.name, value?.token].every((v) => typeof v === 'string');
      return valid ? value : null;
    } catch {
      return null;
    }
  }

  save(session: GuestSession): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(session));
    } catch {
      // sem armazenamento: segue sem lembrar
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // idem
    }
  }
}
