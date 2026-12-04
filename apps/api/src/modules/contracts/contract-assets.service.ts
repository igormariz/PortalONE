import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import type { ContractAsset, ContractAssetKind } from '@portalone/shared';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  contractAssets,
  contractVersionPhotos,
} from '../../db/schema/index.js';
import { env } from '../../env.js';
import { HttpError } from '../../lib/http-error.js';

export const CONTRACT_ASSET_MAX_BYTES = 10 * 1024 * 1024;

const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

type ImageInfo = {
  mimeType: 'image/jpeg' | 'image/png';
  extension: 'jpg' | 'png';
};

function detectImage(buffer: Buffer, filename: string, mimeType: string): ImageInfo {
  if (buffer.length === 0) {
    throw new HttpError(400, 'EMPTY_FILE', 'A imagem enviada está vazia.');
  }

  if (buffer.length > CONTRACT_ASSET_MAX_BYTES) {
    throw new HttpError(400, 'FILE_TOO_LARGE', 'A imagem deve ter no máximo 10 MB.');
  }

  const extension = extname(filename).toLowerCase();

  if (mimeType === 'image/jpeg' && buffer.subarray(0, 3).equals(JPEG_MAGIC)) {
    if (!['.jpg', '.jpeg'].includes(extension)) {
      throw new HttpError(400, 'INVALID_FILE_EXTENSION', 'Use a extensão .jpg ou .jpeg.');
    }
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  if (mimeType === 'image/png' && buffer.subarray(0, 8).equals(PNG_MAGIC)) {
    if (extension !== '.png') {
      throw new HttpError(400, 'INVALID_FILE_EXTENSION', 'Use a extensão .png.');
    }
    return { mimeType: 'image/png', extension: 'png' };
  }

  throw new HttpError(
    400,
    'INVALID_IMAGE',
    'Envie uma imagem JPEG ou PNG válida (MIME, extensão e conteúdo devem coincidir).',
  );
}

function safeAssetPath(relativePath: string): string {
  const root = resolve(env.UPLOAD_DIR);
  const absolutePath = resolve(root, relativePath);

  if (absolutePath !== root && !absolutePath.startsWith(`${root}${sep}`)) {
    throw new HttpError(400, 'INVALID_STORAGE_PATH', 'Caminho de imagem inválido.');
  }

  return absolutePath;
}

function toAsset(row: typeof contractAssets.$inferSelect): ContractAsset {
  return {
    id: row.id,
    kind: row.kind as ContractAssetKind,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes,
    widthPx: row.widthPx,
    heightPx: row.heightPx,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function saveContractAsset(input: {
  kind: ContractAssetKind;
  originalFilename: string;
  mimeType: string;
  buffer: Buffer;
  uploadedBy: string;
}): Promise<ContractAsset> {
  const info = detectImage(input.buffer, input.originalFilename, input.mimeType);

  let widthPx: number | null = null;
  let heightPx: number | null = null;

  try {
    const metadata = await sharp(input.buffer, { failOn: 'error' }).metadata();
    widthPx = metadata.width ?? null;
    heightPx = metadata.height ?? null;
  } catch {
    throw new HttpError(400, 'INVALID_IMAGE_DATA', 'Não foi possível ler a imagem enviada.');
  }

  const relativePath = `contracts/assets/${randomUUID()}.${info.extension}`;
  const absolutePath = safeAssetPath(relativePath);

  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, input.buffer, { flag: 'wx' });

  try {
    const [created] = await db
      .insert(contractAssets)
      .values({
        kind: input.kind,
        originalFilename: input.originalFilename,
        storagePath: relativePath,
        mimeType: info.mimeType,
        fileSizeBytes: input.buffer.length,
        widthPx,
        heightPx,
        uploadedBy: input.uploadedBy,
      })
      .returning();

    if (!created) {
      throw new Error('Unable to create contract asset');
    }

    return toAsset(created);
  } catch (error) {
    await unlink(absolutePath).catch(() => undefined);
    throw error;
  }
}

export async function getContractAssetById(
  assetId: string,
): Promise<{ asset: ContractAsset; absolutePath: string } | null> {
  const [row] = await db
    .select()
    .from(contractAssets)
    .where(eq(contractAssets.id, assetId))
    .limit(1);

  if (!row) {
    return null;
  }

  return {
    asset: toAsset(row),
    absolutePath: safeAssetPath(row.storagePath),
  };
}

export async function getContractAssetFileRecord(
  assetId: string,
): Promise<{ mimeType: string; storagePath: string } | null> {
  const [row] = await db
    .select({
      mimeType: contractAssets.mimeType,
      storagePath: contractAssets.storagePath,
    })
    .from(contractAssets)
    .where(eq(contractAssets.id, assetId))
    .limit(1);

  return row ?? null;
}

export function contractAssetAbsolutePath(storagePath: string): string {
  return safeAssetPath(storagePath);
}

/**
 * Removes a freshly uploaded project photo if it could not be linked to a
 * contract version. Assets already referenced by any version are preserved.
 */
export async function removeUnreferencedContractAsset(assetId: string): Promise<void> {
  const [reference] = await db
    .select({ id: contractVersionPhotos.id })
    .from(contractVersionPhotos)
    .where(eq(contractVersionPhotos.assetId, assetId))
    .limit(1);

  if (reference) return;

  const [row] = await db
    .select({ storagePath: contractAssets.storagePath })
    .from(contractAssets)
    .where(eq(contractAssets.id, assetId))
    .limit(1);

  if (!row) return;

  await db.delete(contractAssets).where(eq(contractAssets.id, assetId));
  await unlink(contractAssetAbsolutePath(row.storagePath)).catch(() => undefined);
}
