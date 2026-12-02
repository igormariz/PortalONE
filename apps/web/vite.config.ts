import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { parseEnv } from 'node:util';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const rootDir = fileURLToPath(new URL('../..', import.meta.url));

/**
 * Reads only VITE_* values from the shared root .env, in Vite's precedence order.
 * We intentionally do not use Vite's loadEnv/envDir: a `NODE_ENV=development`
 * entry in the root file (used by the API) would otherwise make `vite build`
 * emit a development React bundle.
 */
function readRootEnv(mode: string): Record<string, string> {
  const files = ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`];
  const result: Record<string, string> = {};

  for (const file of files) {
    const filePath = resolve(rootDir, file);
    if (existsSync(filePath)) {
      Object.assign(result, parseEnv(readFileSync(filePath, 'utf8')));
    }
  }

  return result;
}

export default defineConfig(({ mode }) => {
  const fileEnv = readRootEnv(mode);
  const apiUrl = (process.env.VITE_API_URL ?? fileEnv.VITE_API_URL ?? '').trim();

  return {
    plugins: [react(), tailwindcss()],
    envDir: false,
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl),
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      host: true,
      port: 5173,
    },
    preview: {
      host: true,
      port: 4173,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom'],
            zod: ['zod'],
          },
        },
      },
    },
  };
});
