import jsPDF from 'jspdf';
import { Catalog, Product, ProductType } from '../types';
import { formatPrice, getImageUrl, roundPrice, stripProductMetaTags } from './utils';
import { drawWatermarkOnCanvas, loadHtmlImage } from './image-watermark';

export type CatalogSortView = 'classification' | 'type' | 'alphabetical';

export type CatalogPdfLayout = 'grid' | 'list';

interface GenerateCatalogPdfParams {
  catalog: Catalog;
  products: Product[];
  productTypes: ProductType[];
  sortBy: CatalogSortView;
  hasActiveFilters?: boolean;
  searchTerm?: string;
  layout?: CatalogPdfLayout;
}

interface LoadedImageAsset {
  dataUrl: string;
  format: 'JPEG' | 'PNG';
  width: number;
  height: number;
}

function sanitizePdfText(input?: string | null): string {
  if (!input) return '';
  return String(input)
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}]/gu, '')
    .replace(/[^\x20-\x7E\u00A0-\u024F\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read blob'));
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function fetchHighQualityImageAsset(
  rawUrl: string | null | undefined,
  options: { width: number; mode: 'cover' | 'contain'; format: 'JPEG' | 'PNG'; targetPx: number },
  watermarkImg?: HTMLImageElement | null
): Promise<LoadedImageAsset | null> {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) return null;

  const optimizedUrl = getImageUrl(rawUrl.trim(), {
    width: options.width,
    quality: 92,
    format: options.format === 'PNG' ? 'png' : 'jpg'
  }) || rawUrl.trim();

  let objectUrlToRevoke: string | null = null;
  try {
    let img: HTMLImageElement | null = null;

    if (!optimizedUrl.startsWith('data:') && !optimizedUrl.startsWith('blob:')) {
      try {
        const res = await fetch(optimizedUrl, { mode: 'cors', credentials: 'omit' });
        if (res.ok) {
          const blob = await res.blob();
          objectUrlToRevoke = URL.createObjectURL(blob);
          img = await loadHtmlImage(objectUrlToRevoke, false);
        }
      } catch {
        // fallback below
      }
    }

    if (!img) {
      try {
        img = await loadHtmlImage(optimizedUrl, true);
      } catch {
        if (optimizedUrl !== rawUrl.trim()) {
          img = await loadHtmlImage(rawUrl.trim(), true);
        } else {
          return null;
        }
      }
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (optimizedUrl.startsWith('data:image/')) {
        return {
          dataUrl: optimizedUrl,
          format: optimizedUrl.includes('image/png') ? 'PNG' : 'JPEG',
          width: img.naturalWidth,
          height: img.naturalHeight
        };
      }
      return null;
    }

    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;

    if (options.mode === 'cover') {
      const size = options.targetPx;
      canvas.width = size;
      canvas.height = size;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);

      const scale = Math.max(size / srcW, size / srcH);
      const drawW = srcW * scale;
      const drawH = srcH * scale;
      const dx = (size - drawW) / 2;
      const dy = (size - drawH) / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, dx, dy, drawW, drawH);

      if (watermarkImg) {
        drawWatermarkOnCanvas(ctx, size, size, watermarkImg, 0.6);
      }

      return {
        dataUrl: canvas.toDataURL('image/jpeg', 0.92),
        format: 'JPEG',
        width: size,
        height: size
      };
    } else {
      // 'contain' preserving aspect ratio cleanly (ideal for catalog logo)
      const maxDim = options.targetPx;
      const scale = Math.min(maxDim / srcW, maxDim / srcH, 1);
      const outW = Math.max(1, Math.round(srcW * scale));
      const outH = Math.max(1, Math.round(srcH * scale));
      canvas.width = outW;
      canvas.height = outH;
      ctx.clearRect(0, 0, outW, outH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, outW, outH);

      const mime = options.format === 'PNG' ? 'image/png' : 'image/jpeg';
      return {
        dataUrl: canvas.toDataURL(mime, 0.94),
        format: options.format,
        width: outW,
        height: outH
      };
    }
  } catch {
    // Fallback if canvas is tainted or fetch failed, try raw blob read for direct dataUrl
    try {
      if (rawUrl.startsWith('data:image/')) {
        return {
          dataUrl: rawUrl,
          format: rawUrl.includes('image/png') ? 'PNG' : 'JPEG',
          width: 400,
          height: 400
        };
      }
      const res = await fetch(optimizedUrl, { mode: 'cors', credentials: 'omit' });
      if (res.ok) {
        const blob = await res.blob();
        const dataUrl = await blobToDataUrl(blob);
        if (blob.type.includes('png') || blob.type.includes('jpeg') || blob.type.includes('jpg')) {
          return {
            dataUrl,
            format: blob.type.includes('png') ? 'PNG' : 'JPEG',
            width: 600,
            height: 600
          };
        }
      }
    } catch {
      // ignore
    }
    return null;
  } finally {
    if (objectUrlToRevoke) {
      URL.revokeObjectURL(objectUrlToRevoke);
    }
  }
}

async function preloadCatalogImages(
  catalog: Catalog,
  products: Product[],
  options?: {
    concurrency?: number;
    productWidth?: number;
    productTargetPx?: number;
    applyWatermark?: boolean;
  }
): Promise<{
  logoAsset: LoadedImageAsset | null;
  productAssets: Map<string, LoadedImageAsset>;
}> {
  const concurrency = options?.concurrency ?? 6;
  const productWidth = options?.productWidth ?? 900;
  const productTargetPx = options?.productTargetPx ?? 720;
  const applyWatermark = options?.applyWatermark ?? true;
  const productAssets = new Map<string, LoadedImageAsset>();
  const urlCache = new Map<string, LoadedImageAsset | null>();

  const logoAsset = catalog.settings?.logo
    ? await fetchHighQualityImageAsset(catalog.settings.logo, {
        width: 500,
        mode: 'contain',
        format: 'PNG',
        targetPx: 400
      })
    : null;

  let watermarkImg: HTMLImageElement | null = null;
  if (applyWatermark && logoAsset?.dataUrl) {
    try {
      watermarkImg = await loadHtmlImage(logoAsset.dataUrl, false);
    } catch {
      watermarkImg = null;
    }
  }

  const uniquePhotoEntries: { productId: string; url: string }[] = [];
  products.forEach((p) => {
    const raw = p.photos?.[0];
    if (raw && typeof raw === 'string' && raw.trim()) {
      uniquePhotoEntries.push({ productId: p.id, url: raw.trim() });
    }
  });

  let cursor = 0;
  const worker = async () => {
    while (cursor < uniquePhotoEntries.length) {
      const idx = cursor++;
      const entry = uniquePhotoEntries[idx];
      if (!entry) continue;

      if (urlCache.has(entry.url)) {
        const cached = urlCache.get(entry.url);
        if (cached) productAssets.set(entry.productId, cached);
        continue;
      }

      const asset = await fetchHighQualityImageAsset(
        entry.url,
        {
          width: productWidth,
          mode: 'cover',
          format: 'JPEG',
          targetPx: productTargetPx
        },
        watermarkImg
      );
      urlCache.set(entry.url, asset);
      if (asset) {
        productAssets.set(entry.productId, asset);
      }
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, uniquePhotoEntries.length)) }, () => worker());
  await Promise.all(workers);

  return { logoAsset, productAssets };
}

interface ProductGroup {
  title: string | null;
  items: Product[];
}

function buildProductGroups(
  products: Product[],
  productTypes: ProductType[],
  sortBy: CatalogSortView
): ProductGroup[] {
  if (sortBy === 'alphabetical') {
    return [{ title: null, items: products }];
  }

  if (sortBy === 'classification') {
    const buckets: Record<'sale' | 'new' | 'stock' | 'out', Product[]> = {
      sale: [],
      new: [],
      stock: [],
      out: []
    };
    products.forEach((p) => {
      const cls = (p.classification || 'stock') as keyof typeof buckets;
      if (buckets[cls]) buckets[cls].push(p);
      else buckets.stock.push(p);
    });

    const labels: Record<'sale' | 'new' | 'stock' | 'out', string> = {
      sale: 'EN OFERTA',
      new: 'NUEVOS',
      stock: 'PRODUCTOS',
      out: 'AGOTADOS'
    };

    return (['sale', 'new', 'stock', 'out'] as const)
      .filter((cls) => buckets[cls].length > 0)
      .map((cls) => ({
        title: `${labels[cls]} (${buckets[cls].length})`,
        items: buckets[cls]
      }));
  }

  // sortBy === 'type'
  const byCat = products.reduce((acc, p) => {
    const catId = p.type_id || 'uncategorized';
    if (!acc[catId]) acc[catId] = [];
    acc[catId].push(p);
    return acc;
  }, {} as Record<string, Product[]>);

  const sortedCatIds = Object.keys(byCat).sort((a, b) => {
    if (a === 'uncategorized') return 1;
    if (b === 'uncategorized') return -1;
    const nameA = productTypes.find((t) => t.id === a)?.name || '';
    const nameB = productTypes.find((t) => t.id === b)?.name || '';
    return nameA.localeCompare(nameB);
  });

  return sortedCatIds.map((catId) => {
    const category = productTypes.find((t) => t.id === catId);
    const cleanCatName = sanitizePdfText(category?.name || 'Otros') || 'Otros';
    return {
      title: `${cleanCatName.toUpperCase()} (${byCat[catId].length})`,
      items: byCat[catId]
    };
  });
}

function getProductPriceDisplay(product: Product, catalog: Catalog) {
  const isWholesaleActive = catalog.settings?.sale_type_wholesale !== false;
  const isRetailActive = catalog.settings?.sale_type_retail !== false;
  const catalogCurrency = catalog.settings?.catalog_currency || 'REF';
  const showRefAsUsd = catalog.settings?.show_ref_as_usd === true;
  const refExtension = showRefAsUsd ? 'USD' : 'REF';
  const isPrimaryUsd = showRefAsUsd && catalog.settings?.primary_currency_usd === true;
  const effectiveRate = (Number(catalog.exchange_rate) || 1) + (Number(catalog.settings?.exchange_rate_margin) || 0);
  const isExactPrices = catalog.settings?.exact_prices === true;

  const refPriceNum = Number(product.ref_price ?? product.price_ref ?? 0);
  const wholesalePrice = product.custom_wholesale_price_mn || roundPrice(refPriceNum * effectiveRate, isExactPrices);
  const saleWholesalePriceRefNum = product.classification === 'sale' ? Number(product.sale_wholesale_price_ref || 0) : 0;
  const saleWholesalePrice =
    product.classification === 'sale' && saleWholesalePriceRefNum > 0
      ? roundPrice(saleWholesalePriceRefNum * effectiveRate, isExactPrices)
      : null;

  let wholesaleMain = '';
  let wholesaleSecondary = '';
  if (isWholesaleActive) {
    if (catalogCurrency === 'USD') {
      const val = saleWholesalePriceRefNum > 0 ? saleWholesalePriceRefNum : refPriceNum;
      wholesaleMain = `$${val.toFixed(2)} USD`;
    } else if (catalogCurrency === 'MN') {
      wholesaleMain = formatPrice(saleWholesalePrice ?? wholesalePrice);
    } else if (isPrimaryUsd) {
      const refVal = saleWholesalePriceRefNum > 0 ? saleWholesalePriceRefNum : refPriceNum;
      wholesaleMain = `$${refVal.toFixed(2)} USD`;
      wholesaleSecondary = formatPrice(saleWholesalePrice ?? wholesalePrice);
    } else {
      const refVal = saleWholesalePriceRefNum > 0 ? saleWholesalePriceRefNum : refPriceNum;
      wholesaleMain = formatPrice(saleWholesalePrice ?? wholesalePrice);
      wholesaleSecondary = `${refVal.toFixed(2)} ${refExtension}`;
    }
  }

  let retailMain = '';
  let retailSecondary = '';
  if (isRetailActive) {
    const isSaleRetail = product.classification === 'sale' && Boolean(product.sale_price);
    const retailMn = isSaleRetail ? Number(product.sale_price) : Number(product.cup_price || 0);
    const refDisplay = isSaleRetail && saleWholesalePriceRefNum > 0 ? saleWholesalePriceRefNum : refPriceNum;

    if (catalogCurrency === 'USD') {
      retailMain = `$${(retailMn / (effectiveRate || 1)).toFixed(2)} USD`;
      if (refPriceNum > 0) retailSecondary = `${refDisplay.toFixed(2)} ${refExtension}`;
    } else if (isPrimaryUsd) {
      const usdVal = refDisplay > 0 ? refDisplay : retailMn / (effectiveRate || 1);
      retailMain = `$${usdVal.toFixed(2)} USD`;
      retailSecondary = formatPrice(retailMn);
    } else {
      retailMain = formatPrice(retailMn);
      if (refPriceNum > 0) retailSecondary = `${refDisplay.toFixed(2)} ${refExtension}`;
    }
  }

  return {
    isWholesaleActive,
    isRetailActive,
    wholesaleMain,
    wholesaleSecondary,
    retailMain,
    retailSecondary,
    minQty: Math.max(1, Number(product.min_wholesale_qty) || 1)
  };
}

export async function generateCatalogPdf({
  catalog,
  products,
  productTypes,
  sortBy,
  hasActiveFilters = false,
  searchTerm = '',
  layout = 'grid'
}: GenerateCatalogPdfParams): Promise<void> {
  const isListLayout = layout === 'list';
  const availableProducts = products.filter((p) => p.classification !== 'out');
  const { logoAsset, productAssets } = await preloadCatalogImages(
    catalog,
    availableProducts,
    isListLayout
      ? {
          concurrency: 8,
          productWidth: 240,
          productTargetPx: 180,
          applyWatermark: false
        }
      : {
          concurrency: 6,
          productWidth: 900,
          productTargetPx: 720,
          applyWatermark: true
        }
  );

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter'
  });

  const pageWidth = 215.9;
  const pageHeight = 279.4;
  const margin = isListLayout ? 8 : 12;
  const usableWidth = pageWidth - margin * 2;
  const footerTopY = pageHeight - 28; // reserve 28mm at bottom on the LAST page for contact info
  const maxContentY = pageHeight - 13; // reserve 13mm at bottom on product pages for page bar only

  const isWholesaleActive = catalog.settings?.sale_type_wholesale !== false;
  const isRetailActive = catalog.settings?.sale_type_retail !== false;

  const viewTitleMap: Record<CatalogSortView, string> = {
    classification: 'Vista por Clasificación',
    type: 'Vista por Tipo',
    alphabetical: 'Vista Alfabética'
  };

  const todayStr = new Date().toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });

  const cleanCatalogName = sanitizePdfText(catalog.name) || 'Catálogo';

  const drawFirstPageHeader = (): number => {
    const headerHeight = 18;
    const headerY = 8;

    // Header card background
    pdf.setFillColor(255, 247, 237); // warm light orange
    pdf.setDrawColor(253, 186, 116); // orange-300
    pdf.setLineWidth(0.35);
    pdf.roundedRect(margin, headerY, usableWidth, headerHeight, 3, 3, 'FD');

    // Left accent bar
    pdf.setFillColor(234, 88, 12); // orange-600
    pdf.roundedRect(margin, headerY, 2.5, headerHeight, 1, 1, 'F');

    let textStartX = margin + 6;
    if (logoAsset) {
      const boxSize = 14.5;
      const boxX = margin + 5.2;
      const boxY = headerY + (headerHeight - boxSize) / 2;

      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(229, 231, 235);
      pdf.setLineWidth(0.2);
      pdf.roundedRect(boxX, boxY, boxSize, boxSize, 2, 2, 'FD');

      const ratio = Math.min((boxSize - 2) / logoAsset.width, (boxSize - 2) / logoAsset.height);
      const drawW = logoAsset.width * ratio;
      const drawH = logoAsset.height * ratio;
      const drawX = boxX + (boxSize - drawW) / 2;
      const drawY = boxY + (boxSize - drawH) / 2;
      pdf.addImage(logoAsset.dataUrl, logoAsset.format, drawX, drawY, drawW, drawH, undefined, 'FAST');

      textStartX = boxX + boxSize + 4.5;
    }

    // Catalog Name
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15.5);
    pdf.setTextColor(17, 24, 39);
    const maxNameWidth = usableWidth - (textStartX - margin) - 42;
    const nameLines = pdf.splitTextToSize(cleanCatalogName, maxNameWidth);
    const displayName = Array.isArray(nameLines) ? nameLines[0] : nameLines;
    pdf.text(displayName, textStartX, headerY + 8.5);

    // Subtitle line (View & Product Count & Filters)
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.2);
    pdf.setTextColor(107, 114, 128);
    const parts = [viewTitleMap[sortBy], `${availableProducts.length} ${availableProducts.length === 1 ? 'producto' : 'productos'}`];
    if (searchTerm.trim()) {
      parts.push(`Búsqueda: "${sanitizePdfText(searchTerm)}"`);
    } else if (hasActiveFilters) {
      parts.push('Con filtros activos');
    }
    const subtitleStr = parts.join('  •  ');
    const clippedSub = pdf.splitTextToSize(subtitleStr, maxNameWidth + 32);
    pdf.text(Array.isArray(clippedSub) ? clippedSub[0] : clippedSub, textStartX, headerY + 14.2);

    // Date badge right
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(194, 65, 12);
    pdf.text(`Fecha: ${todayStr}`, margin + usableWidth - 4, headerY + 8.5, { align: 'right' });

    return headerY + headerHeight + 3.5;
  };

  const drawContinuationHeader = (): number => {
    const y = 8.5;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(55, 65, 81);
    pdf.text(cleanCatalogName, margin, y + 3);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(107, 114, 128);
    pdf.text(`${viewTitleMap[sortBy]}  •  ${todayStr}`, pageWidth - margin, y + 3, { align: 'right' });

    pdf.setDrawColor(229, 231, 235);
    pdf.setLineWidth(0.25);
    pdf.line(margin, y + 4.5, pageWidth - margin, y + 4.5);

    return y + 8;
  };

  let currentY = drawFirstPageHeader();

  // Grid parameters: 4 columns
  const colsCount = 4;
  const colGap = 4.2;
  const rowGap = 2.5;
  const cardWidth = (usableWidth - colGap * (colsCount - 1)) / colsCount; // ~44.8mm
  const imgHeight = 33.5;
  // Adjust compact card height cleanly depending on active pricing modes
  const cardHeight =
    isWholesaleActive && isRetailActive ? 55 : isWholesaleActive || isRetailActive ? 50 : 47;

  const drawSectionHeader = (title: string, yPos: number): number => {
    pdf.setFillColor(243, 244, 246);
    pdf.roundedRect(margin, yPos, usableWidth, 6.5, 1.5, 1.5, 'F');
    pdf.setFillColor(234, 88, 12);
    pdf.rect(margin, yPos, 2, 6.5, 'F');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.2);
    pdf.setTextColor(17, 24, 39);
    pdf.text(title, margin + 4.5, yPos + 4.5);

    return yPos + 9;
  };

  const drawProductCard = (product: Product, x: number, y: number) => {
    const isOut = product.classification === 'out';

    // Card container
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(229, 231, 235);
    pdf.setLineWidth(0.25);
    pdf.roundedRect(x, y, cardWidth, cardHeight, 2, 2, 'FD');

    // Image area
    const asset = productAssets.get(product.id);
    if (asset) {
      pdf.addImage(asset.dataUrl, asset.format, x + 0.3, y + 0.3, cardWidth - 0.6, imgHeight - 0.3, undefined, 'FAST');
    } else {
      pdf.setFillColor(243, 244, 246);
      pdf.rect(x + 0.3, y + 0.3, cardWidth - 0.6, imgHeight - 0.3, 'F');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(156, 163, 175);
      pdf.text('Sin imagen', x + cardWidth / 2, y + imgHeight / 2, { align: 'center' });
    }

    // Classification badge on top-right of image
    if (product.classification === 'sale' || product.classification === 'new' || isOut) {
      const badgeLabel =
        product.classification === 'sale'
          ? 'OFERTA'
          : product.classification === 'new'
            ? 'NUEVO'
            : 'AGOTADO';
      const badgeBg: [number, number, number] =
        product.classification === 'sale'
          ? [239, 68, 68]
          : product.classification === 'new'
            ? [34, 197, 94]
            : [107, 114, 128];

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(5.8);
      const badgeTextWidth = pdf.getTextWidth(badgeLabel);
      const badgeW = badgeTextWidth + 3.2;
      const badgeH = 3.6;
      const badgeX = x + cardWidth - badgeW - 1.5;
      const badgeY = y + 1.5;

      pdf.setFillColor(badgeBg[0], badgeBg[1], badgeBg[2]);
      pdf.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.2, 1.2, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.text(badgeLabel, badgeX + badgeW / 2, badgeY + 2.55, { align: 'center' });
    }

    // Divider below image
    pdf.setDrawColor(243, 244, 246);
    pdf.setLineWidth(0.2);
    pdf.line(x, y + imgHeight, x + cardWidth, y + imgHeight);

    // Card content padding
    const padX = 2.0;
    const innerW = cardWidth - padX * 2;
    let textY = y + imgHeight + 2.9;

    // Product Name (max 2 lines)
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.4);
    pdf.setTextColor(isOut ? 107 : 17, isOut ? 114 : 24, isOut ? 128 : 39);
    const cleanName = sanitizePdfText(product.name) || 'Producto';
    const rawLines = pdf.splitTextToSize(cleanName, innerW);
    const nameLines = Array.isArray(rawLines) ? rawLines.slice(0, 2) : [rawLines];
    if (Array.isArray(rawLines) && rawLines.length > 2 && nameLines[1]) {
      nameLines[1] = nameLines[1].slice(0, Math.max(0, nameLines[1].length - 2)) + '...';
    }
    pdf.text(nameLines, x + padX, textY);
    textY += nameLines.length === 2 ? 5.4 : 3.1;

    const priceInfo = getProductPriceDisplay(product, catalog);

    // Wholesale Block
    if (priceInfo.isWholesaleActive && priceInfo.wholesaleMain) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.8);
      pdf.setTextColor(isOut ? 107 : 234, isOut ? 114 : 88, isOut ? 128 : 12);
      pdf.text(priceInfo.wholesaleMain, x + padX, textY);

      if (priceInfo.wholesaleSecondary) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(5.7);
        pdf.setTextColor(156, 163, 175);
        pdf.text(priceInfo.wholesaleSecondary, x + cardWidth - padX, textY, { align: 'right' });
      }
      textY += 2.5;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(5.3);
      pdf.setTextColor(234, 88, 12);
      pdf.text('POR MAYOR', x + padX, textY);
      pdf.setTextColor(194, 65, 12);
      pdf.text(`min: ${priceInfo.minQty}u`, x + cardWidth - padX, textY, { align: 'right' });
      textY += 2.9;
    }

    // Retail Block
    if (priceInfo.isRetailActive && priceInfo.retailMain) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(priceInfo.isWholesaleActive ? 7.0 : 7.8);
      if (product.classification === 'sale' && product.sale_price) {
        pdf.setTextColor(239, 68, 68);
      } else if (!priceInfo.isWholesaleActive) {
        pdf.setTextColor(isOut ? 107 : 234, isOut ? 114 : 88, isOut ? 128 : 12);
      } else {
        pdf.setTextColor(75, 85, 99);
      }
      pdf.text(priceInfo.retailMain, x + padX, textY);

      if (priceInfo.retailSecondary) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(5.5);
        pdf.setTextColor(156, 163, 175);
        pdf.text(priceInfo.retailSecondary, x + cardWidth - padX, textY, { align: 'right' });
      }
      textY += 2.4;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(5.1);
      pdf.setTextColor(156, 163, 175);
      pdf.text('MINORISTA', x + padX, textY);
      textY += 2.7;
    }

    // Product Code right below the prices (compact, no excess gap)
    const cleanCode = sanitizePdfText(product.code);
    if (cleanCode) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(5.7);
      pdf.setTextColor(107, 114, 128);
      const codeLabel = `Código: ${cleanCode}`;
      const codeLines = pdf.splitTextToSize(codeLabel, innerW);
      let displayCode = Array.isArray(codeLines) ? codeLines[0] : codeLines;
      if (Array.isArray(codeLines) && codeLines.length > 1 && displayCode) {
        displayCode = displayCode.slice(0, Math.max(0, displayCode.length - 2)) + '...';
      }
      pdf.text(displayCode, x + padX, textY);
    }
  };

  const groups = buildProductGroups(availableProducts, productTypes, sortBy);
  let lastContentBottomY = currentY;
  let renderedRowCounter = 0;

  if (isListLayout) {
    const rowHeight = 13.0;
    const rowGap = 0.6;
    const tableHeaderHeight = 5.8;
    const thumbSize = 10.8;

    const thumbColW = 13.2;
    const codeColW = 17.5;
    const catColW = 16.8;
    const typeColW = 21.0;
    const minQtyColW = isWholesaleActive ? 12.0 : 0;
    const wholesaleColW = isWholesaleActive ? 27.0 : 0;
    const retailColW = isRetailActive ? 25.0 : 0;
    const nameColW = Math.max(
      48,
      usableWidth - thumbColW - codeColW - catColW - typeColW - minQtyColW - wholesaleColW - retailColW
    );

    const thumbColX = margin;
    const codeColX = thumbColX + thumbColW;
    const catColX = codeColX + codeColW;
    const nameColX = catColX + catColW;
    const typeColX = nameColX + nameColW;
    const minQtyColX = typeColX + typeColW;
    const wholesaleColX = minQtyColX + minQtyColW;
    const retailColX = wholesaleColX + wholesaleColW;

    const wholesaleRightX = wholesaleColX + wholesaleColW - 1.6;
    const retailRightX = retailColX + retailColW - 1.6;

    const drawListTableHeader = (yPos: number): number => {
      pdf.setFillColor(243, 244, 246);
      pdf.setDrawColor(209, 213, 219);
      pdf.setLineWidth(0.2);
      pdf.rect(margin, yPos, usableWidth, tableHeaderHeight, 'FD');

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.5);
      pdf.setTextColor(75, 85, 99);
      const textY = yPos + 3.9;
      pdf.text('FOTO', thumbColX + thumbColW / 2, textY, { align: 'center' });
      pdf.text('CÓDIGO', codeColX + 1.3, textY);
      pdf.text('CATEGORÍA', catColX + catColW / 2, textY, { align: 'center' });
      pdf.text('PRODUCTO', nameColX + 1.5, textY);
      pdf.text('TIPO', typeColX + typeColW / 2, textY, { align: 'center' });
      if (isWholesaleActive) {
        pdf.text('MÍN.', minQtyColX + minQtyColW / 2, textY, { align: 'center' });
        pdf.text('MAYORISTA', wholesaleRightX, textY, { align: 'right' });
      }
      if (isRetailActive) {
        pdf.text('MINORISTA', retailRightX, textY, { align: 'right' });
      }
      return yPos + tableHeaderHeight + 0.7;
    };

    const drawListRow = (product: Product, yPos: number, rowIndexInGroup: number) => {
      // Subtle zebra row styling for crisp scanning
      if (rowIndexInGroup % 2 === 1) {
        pdf.setFillColor(249, 250, 251);
      } else {
        pdf.setFillColor(255, 255, 255);
      }
      pdf.setDrawColor(229, 231, 235);
      pdf.setLineWidth(0.2);
      pdf.roundedRect(margin, yPos, usableWidth, rowHeight, 1.0, 1.0, 'FD');

      // Subtle vertical column guides
      pdf.setDrawColor(238, 240, 243);
      pdf.setLineWidth(0.15);
      const dividers = [codeColX, catColX, nameColX, typeColX];
      if (isWholesaleActive) {
        dividers.push(minQtyColX, wholesaleColX);
      }
      if (isRetailActive) {
        dividers.push(retailColX);
      }
      dividers.forEach((dx) => {
        pdf.line(dx, yPos + 1.0, dx, yPos + rowHeight - 1.0);
      });

      // 1. Thumbnail at start of row
      const thumbX = thumbColX + 1.2;
      const thumbY = yPos + (rowHeight - thumbSize) / 2;
      const asset = productAssets.get(product.id);
      if (asset) {
        pdf.addImage(asset.dataUrl, asset.format, thumbX, thumbY, thumbSize, thumbSize, undefined, 'FAST');
        pdf.setDrawColor(209, 213, 219);
        pdf.setLineWidth(0.18);
        pdf.rect(thumbX, thumbY, thumbSize, thumbSize, 'S');
      } else {
        pdf.setFillColor(243, 244, 246);
        pdf.setDrawColor(229, 231, 235);
        pdf.setLineWidth(0.18);
        pdf.rect(thumbX, thumbY, thumbSize, thumbSize, 'FD');
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(4.9);
        pdf.setTextColor(156, 163, 175);
        pdf.text('Sin foto', thumbX + thumbSize / 2, thumbY + thumbSize / 2 + 0.6, { align: 'center' });
      }

      // 2. Code column
      const cleanCode = sanitizePdfText(product.code) || '-';
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.2);
      pdf.setTextColor(cleanCode === '-' ? 156 : 55, cleanCode === '-' ? 163 : 65, cleanCode === '-' ? 175 : 81);
      const codeLines = pdf.splitTextToSize(cleanCode, codeColW - 2.2);
      const displayCode = Array.isArray(codeLines) ? codeLines[0] : codeLines;
      pdf.text(displayCode || '-', codeColX + 1.3, yPos + rowHeight / 2 + 1.0);

      // 3. Category / Classification column (in front of Product title)
      const cls = product.classification || 'stock';
      const catBadgeLabel = cls === 'sale' ? 'OFERTA' : cls === 'new' ? 'NUEVO' : 'STOCK';
      const catBadgeBg: [number, number, number] =
        cls === 'sale' ? [239, 68, 68] : cls === 'new' ? [34, 197, 94] : [229, 231, 235];
      const catBadgeText: [number, number, number] =
        cls === 'sale' || cls === 'new' ? [255, 255, 255] : [75, 85, 99];
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(5.5);
      const badgeW = Math.min(catColW - 2.0, pdf.getTextWidth(catBadgeLabel) + 3.4);
      const badgeH = 4.2;
      const badgeX = catColX + (catColW - badgeW) / 2;
      const badgeY = yPos + (rowHeight - badgeH) / 2;
      pdf.setFillColor(catBadgeBg[0], catBadgeBg[1], catBadgeBg[2]);
      pdf.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.1, 1.1, 'F');
      pdf.setTextColor(catBadgeText[0], catBadgeText[1], catBadgeText[2]);
      pdf.text(catBadgeLabel, catColX + catColW / 2, badgeY + 2.85, { align: 'center' });

      // 4. Product Name + optional Details underneath in the same wide column
      const cleanName = sanitizePdfText(product.name) || 'Producto';
      const rawDetails = sanitizePdfText(stripProductMetaTags(product.description || ''));
      const boxMeta =
        product.units_per_box && Number(product.units_per_box) > 1
          ? `Caja: ${Number(product.units_per_box)}u`
          : '';
      const detailsStr = [rawDetails, boxMeta].filter(Boolean).join(' • ');
      const innerNameW = nameColW - 3.0;

      if (detailsStr) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.3);
        pdf.setTextColor(17, 24, 39);
        const rawNameLines = pdf.splitTextToSize(cleanName, innerNameW);
        let displayName = Array.isArray(rawNameLines) ? rawNameLines[0] : rawNameLines;
        if (Array.isArray(rawNameLines) && rawNameLines.length > 1 && displayName) {
          displayName = displayName.slice(0, Math.max(0, displayName.length - 2)) + '...';
        }
        pdf.text(displayName || cleanName, nameColX + 1.5, yPos + 4.8);

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.8);
        pdf.setTextColor(75, 85, 99);
        const rawDetailLines = pdf.splitTextToSize(detailsStr, innerNameW);
        const detailLines = Array.isArray(rawDetailLines) ? rawDetailLines.slice(0, 2) : [rawDetailLines];
        if (Array.isArray(rawDetailLines) && rawDetailLines.length > 2 && detailLines[1]) {
          detailLines[1] = detailLines[1].slice(0, Math.max(0, detailLines[1].length - 2)) + '...';
        }
        pdf.text(detailLines, nameColX + 1.5, detailLines.length === 2 ? yPos + 8.1 : yPos + 9.2, {
          lineHeightFactor: 1.15
        });
      } else {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.5);
        pdf.setTextColor(17, 24, 39);
        const rawNameLines = pdf.splitTextToSize(cleanName, innerNameW);
        const nameLines = Array.isArray(rawNameLines) ? rawNameLines.slice(0, 2) : [rawNameLines];
        if (Array.isArray(rawNameLines) && rawNameLines.length > 2 && nameLines[1]) {
          nameLines[1] = nameLines[1].slice(0, Math.max(0, nameLines[1].length - 2)) + '...';
        }
        if (nameLines.length === 2) {
          pdf.text(nameLines, nameColX + 1.5, yPos + 5.2, { lineHeightFactor: 1.15 });
        } else {
          pdf.text(nameLines[0] || cleanName, nameColX + 1.5, yPos + rowHeight / 2 + 1.0);
        }
      }

      // 5. Product Type column (in front of Minimum Purchase)
      const typeObj = productTypes.find((t) => t.id === product.type_id);
      const cleanTypeName = sanitizePdfText(typeObj?.name) || '-';
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.8);
      pdf.setTextColor(cleanTypeName === '-' ? 156 : 55, cleanTypeName === '-' ? 163 : 65, cleanTypeName === '-' ? 175 : 81);
      const rawTypeLines = pdf.splitTextToSize(cleanTypeName, typeColW - 2.0);
      const typeLines = Array.isArray(rawTypeLines) ? rawTypeLines.slice(0, 2) : [rawTypeLines];
      if (Array.isArray(rawTypeLines) && rawTypeLines.length > 2 && typeLines[1]) {
        typeLines[1] = typeLines[1].slice(0, Math.max(0, typeLines[1].length - 2)) + '...';
      }
      if (typeLines.length === 2) {
        pdf.text(typeLines, typeColX + typeColW / 2, yPos + 5.3, { align: 'center', lineHeightFactor: 1.15 });
      } else {
        pdf.text(typeLines[0] || '-', typeColX + typeColW / 2, yPos + rowHeight / 2 + 0.9, { align: 'center' });
      }

      const priceInfo = getProductPriceDisplay(product, catalog);

      // 6. Minimum Purchase column (in front of Price)
      if (isWholesaleActive) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.6);
        pdf.setTextColor(194, 65, 12);
        pdf.text(`${priceInfo.minQty} u`, minQtyColX + minQtyColW / 2, yPos + rowHeight / 2 + 1.0, { align: 'center' });
      }

      // 7. Wholesale Price column
      if (priceInfo.isWholesaleActive && priceInfo.wholesaleMain) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.1);
        pdf.setTextColor(234, 88, 12);
        pdf.text(
          priceInfo.wholesaleMain,
          wholesaleRightX,
          priceInfo.wholesaleSecondary ? yPos + 5.3 : yPos + rowHeight / 2 + 1.0,
          { align: 'right' }
        );

        if (priceInfo.wholesaleSecondary) {
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(6.1);
          pdf.setTextColor(107, 114, 128);
          pdf.text(priceInfo.wholesaleSecondary, wholesaleRightX, yPos + 9.4, { align: 'right' });
        }
      }

      // 8. Retail Price column
      if (priceInfo.isRetailActive && priceInfo.retailMain) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(priceInfo.isWholesaleActive ? 7.8 : 8.2);
        if (product.classification === 'sale' && product.sale_price) {
          pdf.setTextColor(239, 68, 68);
        } else if (!priceInfo.isWholesaleActive) {
          pdf.setTextColor(234, 88, 12);
        } else {
          pdf.setTextColor(55, 65, 81);
        }
        pdf.text(
          priceInfo.retailMain,
          retailRightX,
          priceInfo.retailSecondary ? yPos + 5.3 : yPos + rowHeight / 2 + 1.0,
          { align: 'right' }
        );

        if (priceInfo.retailSecondary) {
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(6.0);
          pdf.setTextColor(156, 163, 175);
          pdf.text(priceInfo.retailSecondary, retailRightX, yPos + 9.4, { align: 'right' });
        }
      }
    };

    for (let groupIdx = 0; groupIdx < groups.length; groupIdx++) {
      const group = groups[groupIdx];
      if (group.title) {
        const minNeededHeight = 9 + tableHeaderHeight + 0.7 + rowHeight;
        if (currentY + minNeededHeight > maxContentY) {
          pdf.addPage();
          currentY = drawContinuationHeader();
        } else if (groupIdx > 0) {
          currentY += 2.5;
        }
        currentY = drawSectionHeader(group.title, currentY);
      } else {
        if (currentY + tableHeaderHeight + 0.7 + rowHeight > maxContentY) {
          pdf.addPage();
          currentY = drawContinuationHeader();
        }
      }
      currentY = drawListTableHeader(currentY);
      lastContentBottomY = currentY;

      for (let i = 0; i < group.items.length; i++) {
        if (currentY + rowHeight > maxContentY) {
          pdf.addPage();
          currentY = drawContinuationHeader();
          currentY = drawListTableHeader(currentY);
        }
        drawListRow(group.items[i], currentY, i);
        lastContentBottomY = currentY + rowHeight;
        currentY += rowHeight + rowGap;

        renderedRowCounter++;
        if (renderedRowCounter % 12 === 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      }
    }
  } else {
    for (let groupIdx = 0; groupIdx < groups.length; groupIdx++) {
      const group = groups[groupIdx];
      // Ensure section header isn't orphaned at page bottom without at least 1 card row
      if (group.title) {
        const minNeededHeight = 9 + cardHeight;
        if (currentY + minNeededHeight > maxContentY) {
          pdf.addPage();
          currentY = drawContinuationHeader();
        } else if (groupIdx > 0) {
          currentY += 2.5;
        }
        currentY = drawSectionHeader(group.title, currentY);
        lastContentBottomY = currentY;
      }

      // Render products in rows of 4
      for (let i = 0; i < group.items.length; i += colsCount) {
        if (currentY + cardHeight > maxContentY) {
          pdf.addPage();
          currentY = drawContinuationHeader();
        }

        const rowItems = group.items.slice(i, i + colsCount);
        rowItems.forEach((prod, colIdx) => {
          const cardX = margin + colIdx * (cardWidth + colGap);
          drawProductCard(prod, cardX, currentY);
        });

        lastContentBottomY = currentY + cardHeight;
        currentY += cardHeight + rowGap;

        renderedRowCounter++;
        if (renderedRowCounter % 4 === 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      }
    }
  }

  // Prepare Catalog Contact Footer (ONLY rendered on the LAST page)
  const footer = catalog.settings?.footer || {};
  const cleanAddress = sanitizePdfText(footer.address);
  const cleanSchedule = sanitizePdfText(footer.schedule);
  const cleanPhoneRaw = (footer.phone || footer.whatsapp || '').trim();
  const cleanPhoneDisplay = sanitizePdfText(cleanPhoneRaw);
  const telDigits = cleanPhoneRaw.replace(/[^\d+]/g, '');
  const cleanEmail = (footer.email || '').trim();
  const hasFooterContactInfo = Boolean(
    cleanAddress || cleanSchedule || (cleanPhoneDisplay && telDigits) || cleanEmail
  );

  // If the last page's products overlap the reserved contact footer area, move contact footer cleanly to a final page
  if (hasFooterContactInfo && lastContentBottomY > footerTopY - 3) {
    pdf.addPage();
    drawContinuationHeader();
  }

  // Render Page Numbers on EVERY page, and Contact Data ONLY on the LAST page
  const totalPages = pdf.getNumberOfPages();

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    pdf.setPage(pageNum);

    if (pageNum === totalPages && hasFooterContactInfo) {
      // Top footer border
      pdf.setDrawColor(209, 213, 219);
      pdf.setLineWidth(0.3);
      pdf.line(margin, footerTopY, pageWidth - margin, footerTopY);

      const fY = footerTopY + 4;
      const leftColWidth = Math.round(usableWidth * 0.54);
      const rightColX = margin + leftColWidth + 4;
      const rightColWidth = usableWidth - leftColWidth - 4;

      // Left column: Address & Schedule
      let leftY = fY;
      if (cleanAddress) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.2);
        pdf.setTextColor(55, 65, 81);
        pdf.text('Dirección:', margin, leftY);

        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(75, 85, 99);
        const addrLines = pdf.splitTextToSize(cleanAddress, leftColWidth - 16);
        const clippedAddr = Array.isArray(addrLines) ? addrLines.slice(0, 2) : [addrLines];
        pdf.text(clippedAddr, margin + 15, leftY);
        leftY += clippedAddr.length * 3.3 + 0.8;
      }

      if (cleanSchedule) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.2);
        pdf.setTextColor(55, 65, 81);
        pdf.text('Horario:', margin, leftY);

        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(75, 85, 99);
        const schedLines = pdf.splitTextToSize(cleanSchedule, leftColWidth - 14);
        const clippedSched = Array.isArray(schedLines) ? schedLines.slice(0, 2) : [schedLines];
        pdf.text(clippedSched, margin + 12.5, leftY);
      }

      // Right column: Clickable Phone (tel:) & Clickable Email (mailto:)
      let rightY = fY;
      if (cleanPhoneDisplay && telDigits) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.2);
        pdf.setTextColor(55, 65, 81);
        pdf.text('Teléfono:', rightColX, rightY);

        const linkX = rightColX + 14;
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(234, 88, 12);
        pdf.textWithLink(cleanPhoneDisplay, linkX, rightY, { url: `tel:${telDigits}` });
        const phoneWidth = pdf.getTextWidth(cleanPhoneDisplay);
        pdf.setDrawColor(234, 88, 12);
        pdf.setLineWidth(0.2);
        pdf.line(linkX, rightY + 0.6, linkX + phoneWidth, rightY + 0.6);

        rightY += 4.2;
      }

      if (cleanEmail) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.2);
        pdf.setTextColor(55, 65, 81);
        pdf.text('Correo:', rightColX, rightY);

        const linkX = rightColX + 12;
        const availEmailWidth = rightColWidth - 12;
        let emailFontSize = 7.2;
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(emailFontSize);
        if (pdf.getTextWidth(cleanEmail) > availEmailWidth) {
          emailFontSize = 6.2;
          pdf.setFontSize(emailFontSize);
        }
        pdf.setTextColor(234, 88, 12);
        pdf.textWithLink(cleanEmail, linkX, rightY, { url: `mailto:${cleanEmail}` });
        const emailWidth = Math.min(pdf.getTextWidth(cleanEmail), availEmailWidth);
        pdf.setDrawColor(234, 88, 12);
        pdf.setLineWidth(0.2);
        pdf.line(linkX, rightY + 0.6, linkX + emailWidth, rightY + 0.6);
      }
    }

    // Bottom Page Number & Catalog Branding Bar (on every page)
    const pageBarY = pageHeight - 6.5;
    pdf.setDrawColor(229, 231, 235);
    pdf.setLineWidth(0.2);
    pdf.line(margin, pageBarY - 3.5, pageWidth - margin, pageBarY - 3.5);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.2);
    pdf.setTextColor(107, 114, 128);
    pdf.text(`${cleanCatalogName}  •  Catálogo Digital`, margin, pageBarY);

    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(55, 65, 81);
    pdf.text(`Página ${pageNum} de ${totalPages}`, pageWidth - margin, pageBarY, { align: 'right' });
  }

  const safeSlug = (catalog.slug || cleanCatalogName).replace(/[^a-zA-Z0-9_-]/g, '_');
  pdf.save(isListLayout ? `Catalogo_${safeSlug}_Listado.pdf` : `Catalogo_${safeSlug}.pdf`);
}
