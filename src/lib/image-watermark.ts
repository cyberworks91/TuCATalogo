import { getImageUrl } from './utils';

export function loadHtmlImage(src: string, useCrossOrigin: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCrossOrigin) {
      img.crossOrigin = 'anonymous';
    }
    const timer = setTimeout(() => reject(new Error('Image load timeout')), 12000);
    img.onload = () => {
      clearTimeout(timer);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve(img);
      else reject(new Error('Empty image dimensions'));
    };
    img.onerror = (err) => {
      clearTimeout(timer);
      reject(err);
    };
    img.src = src;
  });
}

export async function loadCorsImageElement(rawUrl: string): Promise<{
  img: HTMLImageElement;
  cleanup: () => void;
} | null> {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();

  if (!trimmed.startsWith('data:') && !trimmed.startsWith('blob:')) {
    try {
      const res = await fetch(trimmed, { mode: 'cors', credentials: 'omit' });
      if (res.ok) {
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        try {
          const img = await loadHtmlImage(objectUrl, false);
          return { img, cleanup: () => URL.revokeObjectURL(objectUrl) };
        } catch {
          URL.revokeObjectURL(objectUrl);
        }
      }
    } catch {
      // Fallback below
    }
  }

  try {
    const img = await loadHtmlImage(trimmed, true);
    return { img, cleanup: () => {} };
  } catch {
    return null;
  }
}

export function drawWatermarkOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  logoImg: HTMLImageElement,
  alpha: number = 0.6
) {
  if (!logoImg || logoImg.naturalWidth <= 0 || logoImg.naturalHeight <= 0) return;

  const minDim = Math.min(canvasWidth, canvasHeight);
  const maxWatermarkSize = minDim * 0.13;
  const ratio = Math.min(
    maxWatermarkSize / logoImg.naturalWidth,
    maxWatermarkSize / logoImg.naturalHeight
  );
  const wmW = Math.max(1, logoImg.naturalWidth * ratio);
  const wmH = Math.max(1, logoImg.naturalHeight * ratio);
  const pad = Math.max(8, Math.round(minDim * 0.025));
  const wmX = canvasWidth - wmW - pad;
  const wmY = canvasHeight - wmH - pad;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
  ctx.shadowBlur = Math.max(2, Math.round(minDim * 0.008));
  if ('filter' in ctx) {
    ctx.filter = 'brightness(0.85) contrast(1.15)';
  }
  ctx.drawImage(logoImg, wmX, wmY, wmW, wmH);
  ctx.restore();
}

export async function createWatermarkedImageBlob(
  rawImageUrl: string,
  rawLogoUrl?: string | null,
  options?: { maxWidth?: number; quality?: number; mimeType?: 'image/jpeg' | 'image/webp' | 'image/png' }
): Promise<Blob | null> {
  const maxWidth = options?.maxWidth || 1280;
  const quality = options?.quality ?? 0.85;
  const mimeType = options?.mimeType || 'image/jpeg';

  const optimizedUrl =
    getImageUrl(rawImageUrl, {
      width: maxWidth,
      quality: Math.round(quality * 100),
      format: mimeType === 'image/png' ? 'png' : 'jpg'
    }) || rawImageUrl;

  const loadedImg =
    (await loadCorsImageElement(optimizedUrl)) ||
    (optimizedUrl !== rawImageUrl ? await loadCorsImageElement(rawImageUrl) : null);

  if (!loadedImg) return null;

  let loadedLogo: { img: HTMLImageElement; cleanup: () => void } | null = null;
  try {
    if (rawLogoUrl && rawLogoUrl.trim()) {
      const optimizedLogo =
        getImageUrl(rawLogoUrl, { width: 512, quality: 90, format: 'png' }) || rawLogoUrl;
      loadedLogo =
        (await loadCorsImageElement(optimizedLogo)) ||
        (optimizedLogo !== rawLogoUrl ? await loadCorsImageElement(rawLogoUrl) : null);
    }

    const srcW = loadedImg.img.naturalWidth;
    const srcH = loadedImg.img.naturalHeight;
    const scale = Math.min(1, maxWidth / Math.max(srcW, srcH));
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(loadedImg.img, 0, 0, outW, outH);

    if (loadedLogo) {
      drawWatermarkOnCanvas(ctx, outW, outH, loadedLogo.img, 0.6);
    }

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    });
  } catch {
    return null;
  } finally {
    loadedImg.cleanup();
    loadedLogo?.cleanup();
  }
}

export async function downloadProductImageWithWatermark(
  rawImageUrl: string,
  rawLogoUrl: string | null | undefined,
  productName: string
): Promise<boolean> {
  const safeBaseName = (productName || 'producto')
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'producto';

  try {
    const blob = await createWatermarkedImageBlob(rawImageUrl, rawLogoUrl, {
      maxWidth: 1280,
      quality: 0.88,
      mimeType: 'image/jpeg'
    });

    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeBaseName}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    }

    // Fallback direct fetch download if canvas conversion wasn't possible
    const highUrl = getImageUrl(rawImageUrl, { width: 1280, quality: 85, format: 'jpg' }) || rawImageUrl;
    const res = await fetch(highUrl, { mode: 'cors', credentials: 'omit' });
    if (res.ok) {
      const rawBlob = await res.blob();
      const url = URL.createObjectURL(rawBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeBaseName}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    }
  } catch (err) {
    console.warn('Error downloading image with watermark:', err);
  }
  return false;
}
