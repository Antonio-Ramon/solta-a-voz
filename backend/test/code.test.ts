import { CODE_ALPHABET } from '@solta-a-voz/shared';
import { describe, expect, it } from 'vitest';
import { generateCode, normalizeCode } from '../src/party/code.js';

describe('code', () => {
  it('generateCode devolve 4 caracteres do alfabeto', () => {
    expect(generateCode(() => false)).toMatch(new RegExp(`^[${CODE_ALPHABET}]{4}$`));
  });

  it('generateCode tenta de novo enquanto o código está em uso', () => {
    let calls = 0;
    generateCode(() => ++calls <= 2);
    expect(calls).toBe(3);
  });

  it('normalizeCode apara e passa para maiúsculas', () => {
    expect(normalizeCode(' ab2c ')).toBe('AB2C');
  });
});

it('desiste quando todos os códigos estão em uso', () => {
  expect(() => generateCode(() => true)).toThrow();
}, 1000);
