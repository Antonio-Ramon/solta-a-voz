import { randomInt } from 'node:crypto';
import { CODE_ALPHABET } from '@solta-a-voz/shared';

export function generateCode(isTaken: (code: string) => boolean): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    const code = Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    if (!isTaken(code)) return code;
  }
  throw new Error('Nenhum código livre.');
}

export function normalizeCode(input: string): string {
  return input.trim().toUpperCase();
}
