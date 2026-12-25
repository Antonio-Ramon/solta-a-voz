import { TestBed } from '@angular/core/testing';
import { GuestSessionService } from './guest-session.service';

const KEY = 'solta-a-voz.session';
const session = { code: 'AB2C', name: 'Ana', token: 't-1' };

describe('GuestSessionService', () => {
  let service: GuestSessionService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(GuestSessionService);
  });

  afterEach(() => vi.restoreAllMocks());

  it('devolve o que foi salvo', () => {
    service.save(session);
    expect(service.load()).toEqual(session);
  });

  it('devolve null com JSON corrompido ou formato errado', () => {
    localStorage.setItem(KEY, '{nao é json');
    expect(service.load()).toBeNull();
    localStorage.setItem(KEY, '{"code":"AB2C"}');
    expect(service.load()).toBeNull();
  });

  it('clear remove a sessão', () => {
    service.save(session);
    service.clear();
    expect(service.load()).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('não lança quando o localStorage falha', () => {
    const fail = () => {
      throw new Error('indisponível');
    };
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(fail);
    }
    expect(() => service.save(session)).not.toThrow();
    expect(() => service.clear()).not.toThrow();
    expect(service.load()).toBeNull();
  });
});
