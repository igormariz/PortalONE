export async function compressImage(
  file: File,
  maxDimension: number,
  quality = 0.86,
): Promise<File> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione uma imagem JPEG ou PNG.');
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');

  if (!context) {
    bitmap.close();
    throw new Error('Não foi possível processar a imagem.');
  }

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Não foi possível converter a imagem.'));
      },
      'image/jpeg',
      quality,
    );
  });

  return new File([blob], 'contrato.jpg', { type: 'image/jpeg' });
}
