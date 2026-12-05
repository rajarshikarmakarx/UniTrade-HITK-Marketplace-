const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB (LM-4)
const MAX_DIMENSION = 1600;
const THUMB_DIMENSION = 480;

export interface ProcessedImage {
  fullBlob: Blob;
  thumbBlob: Blob;
  previewUrl: string;
  mimeType: string;
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_TYPES.has(file.type)) {
    return `${file.name}: Only JPEG, PNG, or WebP images are allowed.`;
  }
  if (file.size > MAX_INPUT_BYTES) {
    return `${file.name}: Image exceeds the 5 MB limit.`;
  }
  return null;
}

async function resizeToBlob(
  img: HTMLImageElement,
  maxEdge: number,
  quality: number
): Promise<Blob> {
  let { width, height } = img;
  if (width > maxEdge || height > maxEdge) {
    if (width >= height) {
      height = Math.round((height * maxEdge) / width);
      width = maxEdge;
    } else {
      width = Math.round((width * maxEdge) / height);
      height = maxEdge;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Image compression failed'));
          return;
        }
        resolve(blob);
      },
      'image/webp',
      quality
    );
  });
}

export async function compressListingImage(file: File): Promise<ProcessedImage> {
  const err = validateImageFile(file);
  if (err) throw new Error(err);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode ${file.name}`));
      el.src = objectUrl;
    });

    const [fullBlob, thumbBlob] = await Promise.all([
      resizeToBlob(img, MAX_DIMENSION, 0.85),
      resizeToBlob(img, THUMB_DIMENSION, 0.78),
    ]);

    return {
      fullBlob,
      thumbBlob,
      previewUrl: URL.createObjectURL(fullBlob),
      mimeType: 'image/webp',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
