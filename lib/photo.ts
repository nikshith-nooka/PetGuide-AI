// Photo helpers with no model runtime, so screens that only store photos don't pull in onnxruntime-web.
// Downscaled JPEG data URL for the local feedback store and scan history. Short side 256 keeps the store small;
// it is below some models' input size (e.g. 384), so retraining from feedback upsamples these images.
export async function toDataUrl(file: Blob, short = 256): Promise<string> {
  const bmp = await createImageBitmap(file);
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
