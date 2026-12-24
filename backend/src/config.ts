import { z } from 'zod';

export interface Config {
  port: number;
  staticDir: string | null;
}

export class ConfigError extends Error {}

const schema = z.object({
  // linha `PORT=` vazia no .env vale como ausente (a coerção daria 0, porta aleatória)
  PORT: z.preprocess(
    (value) => (typeof value === 'string' && !value.trim() ? undefined : value),
    z.coerce.number().int().min(0).max(65535).default(3000),
  ),
  STATIC_DIR: z.string().optional(),
});

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) throw new ConfigError(z.prettifyError(parsed.error));
  return { port: parsed.data.PORT, staticDir: parsed.data.STATIC_DIR || null };
}
