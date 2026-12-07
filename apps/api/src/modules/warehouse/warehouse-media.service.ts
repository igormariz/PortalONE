import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import sharp from 'sharp';
import { env } from '../../env.js';
import { HttpError } from '../../lib/http-error.js';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const WEBP_MAGIC = Buffer.from('WEBP', 'ascii');

function detectImageFormat(buffer: Buffer): 'png' | 'jpeg' | 'webp' {
  if (buffer.length === 0) {
    throw new HttpError(400, 'INVALID_IMAGE_FILE', 'A imagem enviada está vazia.');
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new HttpError(
      400,
      'WAREHOUSE_IMAGE_TOO_LARGE',
      'A imagem deve ter no máximo 5 MB.',
    );
  }

  if (buffer.subarray(0, 8).equals(PNG_MAGIC)) return 'png';
  if (buffer.subarray(0, 3).equals(JPEG_MAGIC)) return 'jpeg';
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).equals(WEBP_MAGIC)
  ) {
    return 'webp';
  }

  throw new HttpError(
    400,
    'INVALID_IMAGE_FILE',
    'Envie uma imagem JPEG, PNG ou WebP válida.',
  );
}

function warehouseModelsDirectory(): string {
  return resolve(env.UPLOAD_DIR, 'warehouse', 'models');
}

function safeWarehouseImagePath(relativePath: string): string {
  const root = resolve(env.UPLOAD_DIR);
  const absolutePath = resolve(root, relativePath);

  if (absolutePath !== root && !absolutePath.startsWith(`${root}${sep}`)) {
    throw new HttpError(
      400,
      'INVALID_STORAGE_PATH',
      'Caminho de imagem inválido.',
    );
  }

  return absolutePath;
}

export type WarehouseImageUpload = {
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
};

export async function saveWarehouseImage(
  input: WarehouseImageUpload,
): Promise<{ imagePath: string; thumbPath: string }> {
  detectImageFormat(input.buffer);

  let width: number | undefined;
  let height: number | undefined;
  try {
    const metadata = await sharp(input.buffer, { failOn: 'error' }).metadata();
    width = metadata.width;
    height = metadata.height;
  } catch {
    throw new HttpError(
      400,
      'INVALID_IMAGE_FILE',
      'Não foi possível ler a imagem enviada.',
    );
  }

  if (!width || !height) {
    throw new HttpError(
      400,
      'INVALID_IMAGE_FILE',
      'A imagem enviada não possui dimensões válidas.',
    );
  }

  let imageBuffer: Buffer;
  let thumbBuffer: Buffer;
  try {
    imageBuffer = await sharp(input.buffer, { failOn: 'error' })
      .rotate()
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();

    thumbBuffer = await sharp(input.buffer, { failOn: 'error' })
      .rotate()
      .resize({ width: 320, height: 320, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
  } catch {
    throw new HttpError(
      400,
      'INVALID_IMAGE_FILE',
      'Não foi possível converter a imagem enviada.',
    );
  }

  const id = randomUUID();
  const imagePath = `warehouse/models/${id}.webp`;
  const thumbPath = `warehouse/models/${id}_thumb.webp`;
  const imageAbsolutePath = safeWarehouseImagePath(imagePath);
  const thumbAbsolutePath = safeWarehouseImagePath(thumbPath);

  await mkdir(warehouseModelsDirectory(), { recursive: true });

  try {
    await writeFile(imageAbsolutePath, imageBuffer, { flag: 'wx' });
    await writeFile(thumbAbsolutePath, thumbBuffer, { flag: 'wx' });
  } catch (error) {
    await unlink(imageAbsolutePath).catch(() => undefined);
    await unlink(thumbAbsolutePath).catch(() => undefined);
    throw error;
  }

  return { imagePath, thumbPath };
}

export async function removeWarehouseImage(
  relativePath: string | null | undefined,
): Promise<void> {
  if (!relativePath) return;
  const absolutePath = safeWarehouseImagePath(relativePath);
  await unlink(absolutePath).catch(() => undefined);
}

export function resolveWarehouseMediaPath(filename: string): string {
  if (
    !filename ||
    filename.includes('..') ||
    filename.includes('/') ||
    filename.includes('\\')
  ) {
    throw new HttpError(400, 'INVALID_MEDIA_FILENAME', 'Nome de mídia inválido.');
  }

  if (!/^[0-9a-f-]{36}(?:_thumb)?\.webp$/.test(filename)) {
    throw new HttpError(404, 'WAREHOUSE_MEDIA_NOT_FOUND', 'Mídia não encontrada.');
  }

  const directory = warehouseModelsDirectory();
  const absolutePath = resolve(directory, filename);

  if (dirname(absolutePath) !== directory) {
    throw new HttpError(400, 'INVALID_MEDIA_FILENAME', 'Nome de mídia inválido.');
  }

  return absolutePath;
}
