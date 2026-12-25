import type { ClientMessage } from '@solta-a-voz/shared';
import { z } from 'zod';

const text = z.string();

const clientMessage: z.ZodType<ClientMessage> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('stage:open'), code: text.exactOptional() }),
  z.object({ type: z.literal('party:peek'), code: text }),
  z.object({ type: z.literal('guest:join'), code: text, name: text, partyName: text.exactOptional() }),
  z.object({ type: z.literal('guest:resume'), code: text, token: text }),
  z.object({ type: z.literal('request:set'), video: text }),
  z.object({ type: z.literal('request:remove'), requestId: text }),
  z.object({ type: z.literal('reaction:send'), emoji: text }),
  z.object({ type: z.literal('performance:skip') }),
  z.object({ type: z.literal('party:end') }),
  z.object({ type: z.literal('song:ended'), performanceId: text }),
  z.object({ type: z.literal('song:error'), performanceId: text }),
]);

/** `null` para qualquer coisa que não seja uma mensagem do contrato. */
export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    return clientMessage.safeParse(JSON.parse(raw)).data ?? null;
  } catch {
    return null;
  }
}
