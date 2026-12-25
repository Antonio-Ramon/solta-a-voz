import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { HomePage } from './home.page';

describe('HomePage', () => {
  async function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const input = el.querySelector('input')!;
    const submit = el.querySelector<HTMLButtonElement>('button[type=submit]')!;
    const type = async (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return { el, submit, type, navigate };
  }

  it('digitar ab2c e confirmar navega para /festa/AB2C', async () => {
    const { submit, type, navigate } = await render();
    await type('  ab2c ');
    expect(submit.disabled).toBe(false);
    submit.click();
    expect(navigate).toHaveBeenCalledWith(['/festa', 'AB2C']);
  });

  it('mantém o botão desabilitado sem exatamente 4 caracteres', async () => {
    const { el, submit, type, navigate } = await render();
    for (const value of ['', 'ab2', 'ab2cd', '    ']) {
      await type(value);
      expect(submit.disabled).toBe(true);
    }
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('abre a festa no Telão', async () => {
    const { el, navigate } = await render();
    el.querySelector<HTMLButtonElement>('button[type=button]')!.click();
    expect(navigate).toHaveBeenCalledWith(['/tv', 'nova'], { state: { opened: true } });
  });
});
