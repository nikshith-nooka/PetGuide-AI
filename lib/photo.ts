// Photo helpers with no model runtime, so screens that only store photos don't pull in onnxruntime-web.
// Every photo is checked (type and file size) before it is decoded, and refused after decoding if it is enormous.
// Photos are only ever drawn on a canvas on this device; nothing here, or anywhere in the app, uploads them.

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'];
export const MAX_PHOTO_BYTES = 25_000_000;
export const MAX_PHOTO_SIDE = 12_000;
export const MAX_PHOTO_PIXELS = 50_000_000;

/** Why a picked file can't be used as a photo, or undefined when it can. Runs before anything is decoded. */
export function photoProblem(f: { type: string; size: number; name?: string }): string | undefined {
  // Some systems give no type (e.g. a camera roll export); fall back to the file name.
  const typeOk = f.type ? PHOTO_TYPES.includes(f.type) : /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name ?? '');
  if (!typeOk) return /hei[cf]/i.test(`${f.type} ${f.name ?? ''}`)
    ? 'HEIC photos (the iPhone default) can\'t be read in this browser. Choose a JPEG, PNG or WebP copy instead.'
    : 'That file isn\'t a photo PetGuide can read. Choose a JPEG, PNG, WebP, GIF or BMP image.';
  if (f.size === 0) return 'That photo is empty. Choose another one.';
  if (f.size > MAX_PHOTO_BYTES) return `That photo is too large (over ${MAX_PHOTO_BYTES / 1e6} MB). Choose a smaller one.`;
  return undefined;
}

/** Decodes a photo after the checks above, and refuses one with absurd dimensions. Close the bitmap when done. */
export async function decodePhoto(file: Blob): Promise<ImageBitmap> {
  const problem = photoProblem({ type: file.type, size: file.size, name: (file as File).name });
  if (problem) throw new Error(problem);
  // The browser's own decode error ("The source image could not be decoded.") means nothing to an owner.
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That photo is damaged or not really an image. Choose another one.'); });
  if (bmp.width > MAX_PHOTO_SIDE || bmp.height > MAX_PHOTO_SIDE || bmp.width * bmp.height > MAX_PHOTO_PIXELS) {
    bmp.close();
    throw new Error('That photo is too large to open. Choose a smaller one.');
  }
  return bmp;
}

// Downscaled JPEG data URL for the local feedback store and scan history. Short side 256 keeps the store small;
// it is below some models' input size (e.g. 384), so retraining from feedback upsamples these images.
export async function toDataUrl(file: Blob, short = 256): Promise<string> {
  const bmp = await decodePhoto(file);
  const k = Math.min(1, short / Math.min(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}
