import type { ErrorCode } from '@solta-a-voz/shared';
import { expect } from 'vitest';
import { PartyError } from '../src/party/party.js';

export function expectError(fn: () => unknown, code: ErrorCode) {
  expect(fn).toThrow(PartyError);
  expect(fn).toThrow(expect.objectContaining({ code }));
}
