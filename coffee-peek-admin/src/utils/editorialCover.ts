import type { EditorialCrop } from '../api/editorialCollections';
export interface EditorialSource {
  file: File;
  width: number;
  height: number;
}
export function fitEditorialSource(width: number, height: number, availableWidth: number, availableHeight: number) {
  const scale = Math.max(0, Math.min(1, availableWidth / width, availableHeight / height));
  return { width: width * scale, height: height * scale };
}
export function calculateEditorialCrop(
  width: number,
  height: number,
  zoom = 1,
  horizontal = 0.5,
  vertical = 0.5,
): EditorialCrop {
  const cropWidth = Math.min(width, height * 1.5) / Math.max(1, zoom);
  const cropHeight = cropWidth / 1.5;
  return {
    x: ((width - cropWidth) * horizontal) / width,
    y: ((height - cropHeight) * vertical) / height,
    width: cropWidth / width,
    height: cropHeight / height,
  };
}
function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Не удалось подготовить изображение'))),
      'image/jpeg',
      quality,
    ),
  );
}
export async function normalizeEditorialSource(blob: Blob): Promise<EditorialSource> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(blob.type))
    throw new Error('Выберите JPEG, PNG или WebP');
  if (blob.size > 20 * 1024 * 1024) throw new Error('Выберите изображение размером до 20 МБ');
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Редактор изображений недоступен в этом браузере');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let normalized = await canvasBlob(canvas, 0.9);
    for (const quality of [0.8, 0.65, 0.5]) {
      if (normalized.size <= 1024 * 1024) break;
      normalized = await canvasBlob(canvas, quality);
    }
    if (normalized.size > 1024 * 1024)
      throw new Error('Не удалось сжать исходное изображение до 1 МБ. Выберите другое фото.');
    return {
      file: new File([normalized], 'editorial-cover.jpg', { type: 'image/jpeg' }),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    bitmap.close();
  }
}
export async function renderEditorialCrop(source: EditorialSource, crop: EditorialCrop): Promise<Blob> {
  const bitmap = await createImageBitmap(source.file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 600;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Редактор изображений недоступен');
    context.drawImage(
      bitmap,
      crop.x * source.width,
      crop.y * source.height,
      crop.width * source.width,
      crop.height * source.height,
      0,
      0,
      900,
      600,
    );
    return await canvasBlob(canvas, 0.85);
  } finally {
    bitmap.close();
  }
}
