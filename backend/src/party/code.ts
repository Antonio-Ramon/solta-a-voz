import { randomInt } from 'node:crypto';
import { CODE_ALPHABET } from '@solta-a-voz/shared';

export function generateCode(isTaken: (code: string) => boolean): string {
  let code: string;
  do {
    code = Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
  } while (isTaken(code));
  return code;
}

export function normalizeCode(input: string): string {
  return input.trim().toUpperCase();
}
