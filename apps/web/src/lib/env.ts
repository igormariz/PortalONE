import { z } from 'zod';

const envSchema = z.object({
  VITE_API_URL: z.url(),
});

const parsed = envSchema.safeParse(import.meta.env);

export const apiConfig = parsed.success
  ? ({
      ok: true,
      baseUrl: parsed.data.VITE_API_URL.replace(/\/+$/, ''),
    } as const)
  : ({
      ok: false,
      message:
        'VITE_API_URL não está definida ou não é uma URL válida. Configure a variável no .env (ou como build ARG no EasyPanel) e gere o build novamente.',
    } as const);
