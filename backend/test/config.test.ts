import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('usa os padrões quando o ambiente está vazio', () => {
    expect(loadConfig({})).toEqual({ port: 3000, staticDir: null });
  });

  it.each(['', '   '])('trata PORT "%s" como ausente', (PORT) => {
    expect(loadConfig({ PORT }).port).toBe(3000);
  });

  it('rejeita PORT que não é número', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(ConfigError);
  });
});
