import { getContrastTextColor } from './colorUtils.ts';
import type { TierBoardState, TierItem } from '../types/tier.ts';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        // Break overly long single words cleanly
        if (ctx.measureText(word).width > maxWidth) {
          let slice = '';
          for (const ch of word) {
            if (ctx.measureText(slice + ch).width > maxWidth && slice) {
              lines.push(slice);
              slice = ch;
            } else {
              slice += ch;
            }
          }
          current = slice;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

async function loadImageCorsSafe(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;

  // Same-origin or data URLs load directly; external URLs try fetch->Blob first for clean CORS
  const isSameOrigin = url.startsWith('/') || url.startsWith('data:') || url.startsWith('blob:');
  let objectUrl: string | null = null;

  try {
    if (!isSameOrigin) {
      const resp = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      objectUrl = URL.createObjectURL(blob);
    }

    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const image = new Image();
      if (isSameOrigin && !url.startsWith('data:') && !url.startsWith('blob:')) {
        image.crossOrigin = 'anonymous';
      }
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = objectUrl ?? url;
    });

    return img;
  } catch {
    return null;
  } finally {
    if (objectUrl) {
      // Wait a tick isn't needed after onload resolved, safe to revoke after drawing if handled carefully;
      // revoke after canvas draw or skip immediate revoke until export completes.
    }
  }
}

export async function renderBoardToPngBlob(
  state: TierBoardState,
): Promise<{ blob: Blob; fallbackTextCount: number }> {
  const { boardConfig, tiers, items, placements } = state;
  const scale = 2; // 2x high-DPI rendering

  const width = 1240;
  const paddingX = 32;
  const paddingY = 28;
  const boardWidth = width - paddingX * 2;
  const labelWidth = 152;
  const rowContentWidth = boardWidth - labelWidth;
  const rowGap = 6;
  const tileGap = 10;
  const rowPad = 12;

  const baseTileW =
    boardConfig.tileSize === 'sm' ? 84 : boardConfig.tileSize === 'lg' ? 140 : 110;
  const baseTileH =
    boardConfig.tileAspect === '3:4'
      ? Math.round((baseTileW * 4) / 3)
      : boardConfig.tileAspect === '4:3'
        ? Math.round((baseTileW * 3) / 4)
        : baseTileW;
  const captionExtraH = boardConfig.captionMode === 'below' ? 28 : 0;
  const totalTileH = baseTileH + captionExtraH;

  // Theme colors
  const palette =
    boardConfig.boardTheme === 'light'
      ? {
          canvasBg: '#F8FAFC',
          boardBg: '#FFFFFF',
          rowBg: '#F1F5F9',
          border: '#CBD5E1',
          title: '#0F172A',
          subtitle: '#475569',
          watermark: '#64748B',
        }
      : boardConfig.boardTheme === 'black'
        ? {
            canvasBg: '#000000',
            boardBg: '#09090B',
            rowBg: '#111114',
            border: '#27272A',
            title: '#FAFAFA',
            subtitle: '#A1A1AA',
            watermark: '#71717A',
          }
        : {
            canvasBg: '#090D16',
            boardBg: '#0F172A',
            rowBg: '#162033',
            border: '#1E293B',
            title: '#F8FAFC',
            subtitle: '#94A3B8',
            watermark: '#64748B',
          };

  // Preload all ranked item images safely
  const rankedIds = new Set<string>();
  for (const tier of tiers) {
    for (const id of placements[tier.id] ?? []) {
      rankedIds.add(id);
    }
  }

  const imageMap = new Map<string, HTMLImageElement>();
  let fallbackTextCount = 0;

  await Promise.all(
    Array.from(rankedIds).map(async (itemId) => {
      const item = items[itemId];
      if (!item || item.kind !== 'image' || !item.imageUrl) return;
      const loaded = await loadImageCorsSafe(item.imageUrl);
      if (loaded) {
        imageMap.set(itemId, loaded);
      } else {
        fallbackTextCount += 1;
      }
    }),
  );

  // Measure layout using a scratch canvas
  const scratch = document.createElement('canvas');
  const sCtx = scratch.getContext('2d')!;

  const colsPerRow = Math.max(
    1,
    Math.floor((rowContentWidth - rowPad * 2 + tileGap) / (baseTileW + tileGap)),
  );

  interface MeasuredRow {
    tier: (typeof tiers)[number];
    itemList: TierItem[];
    labelLines: string[];
    rowHeight: number;
  }

  const measuredRows: MeasuredRow[] = tiers.map((tier) => {
    const itemList = (placements[tier.id] ?? [])
      .map((id) => items[id])
      .filter((x): x is TierItem => Boolean(x));

    const labelLen = tier.label.length;
    const labelFontSize = labelLen > 120 ? 12 : labelLen > 40 ? 14 : labelLen > 12 ? 17 : 24;
    sCtx.font = `700 ${labelFontSize}px "Outfit", system-ui, sans-serif`;
    const labelLines = wrapTextLines(sCtx, tier.label || 'Tier', labelWidth - 24);
    const labelTextH = labelLines.length * (labelFontSize + 5) + 28;

    const tileRows = Math.max(1, Math.ceil(itemList.length / colsPerRow));
    const tilesBlockH =
      itemList.length === 0
        ? baseTileH + rowPad * 2
        : tileRows * totalTileH + (tileRows - 1) * tileGap + rowPad * 2;

    const rowHeight = Math.max(96, labelTextH, tilesBlockH);
    return { tier, itemList, labelLines, rowHeight };
  });

  const headerHeight = boardConfig.showHeader
    ? boardConfig.subtitle.trim()
      ? 92
      : 64
    : 0;
  const watermarkHeight = boardConfig.showWatermark ? 38 : 12;
  const totalRowsHeight =
    measuredRows.reduce((sum, r) => sum + r.rowHeight, 0) +
    Math.max(0, measuredRows.length - 1) * rowGap;
  const totalHeight = paddingY * 2 + headerHeight + totalRowsHeight + watermarkHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Fill background
  ctx.fillStyle = palette.canvasBg;
  ctx.fillRect(0, 0, width, totalHeight);

  let cursorY = paddingY;

  // Optional header
  if (boardConfig.showHeader) {
    ctx.fillStyle = palette.title;
    ctx.font = '700 28px "Outfit", system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(boardConfig.title || 'Tier List', paddingX, cursorY, boardWidth);

    if (boardConfig.subtitle.trim()) {
      ctx.fillStyle = palette.subtitle;
      ctx.font = '500 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(boardConfig.subtitle, paddingX, cursorY + 38, boardWidth);
    }
    cursorY += headerHeight;
  }

  // Draw each tier row
  for (const row of measuredRows) {
    const { tier, itemList, labelLines, rowHeight } = row;
    const rowX = paddingX;
    const rowY = cursorY;

    // Row container background & border
    ctx.save();
    roundRectPath(ctx, rowX, rowY, boardWidth, rowHeight, 10);
    ctx.fillStyle = palette.rowBg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.border;
    ctx.stroke();
    ctx.clip();

    // Label column fill
    ctx.fillStyle = tier.color || '#EF4444';
    ctx.fillRect(rowX, rowY, labelWidth, rowHeight);

    // Label text
    const labelLen = tier.label.length;
    const labelFontSize = labelLen > 120 ? 12 : labelLen > 40 ? 14 : labelLen > 12 ? 17 : 24;
    const lineHeight = labelFontSize + 5;
    const textColor =
      tier.textColorMode === 'custom' && tier.customTextColor
        ? tier.customTextColor
        : getContrastTextColor(tier.color);

    ctx.fillStyle = textColor;
    ctx.font = `700 ${labelFontSize}px "Outfit", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const totalTextBlockH = labelLines.length * lineHeight;
    let textStartY = rowY + rowHeight / 2 - totalTextBlockH / 2 + lineHeight / 2;
    for (const line of labelLines) {
      ctx.fillText(line, rowX + labelWidth / 2, textStartY, labelWidth - 18);
      textStartY += lineHeight;
    }

    // Draw items in row
    const contentStartX = rowX + labelWidth + rowPad;
    const contentStartY = rowY + rowPad;

    itemList.forEach((item, idx) => {
      const col = idx % colsPerRow;
      const rIdx = Math.floor(idx / colsPerRow);
      const tx = contentStartX + col * (baseTileW + tileGap);
      const ty = contentStartY + rIdx * (totalTileH + tileGap);
      const radius = boardConfig.roundedTiles ? 10 : 2;

      ctx.save();
      roundRectPath(ctx, tx, ty, baseTileW, totalTileH, radius);
      ctx.clip();

      // Tile background
      const tileBg =
        item.kind === 'text'
          ? item.bgColor || '#1E293B'
          : boardConfig.tileStyle === 'white'
            ? '#FFFFFF'
            : boardConfig.tileStyle === 'transparent'
              ? 'transparent'
              : '#0B1120';

      if (tileBg !== 'transparent') {
        ctx.fillStyle = tileBg;
        ctx.fillRect(tx, ty, baseTileW, totalTileH);
      }

      const loadedImg = imageMap.get(item.id);
      if (item.kind === 'image' && loadedImg) {
        const iw = loadedImg.naturalWidth || loadedImg.width;
        const ih = loadedImg.naturalHeight || loadedImg.height;
        if (iw > 0 && ih > 0) {
          if (boardConfig.imageFit === 'cover') {
            const scaleFactor = Math.max(baseTileW / iw, baseTileH / ih);
            const dw = iw * scaleFactor;
            const dh = ih * scaleFactor;
            ctx.drawImage(
              loadedImg,
              tx + (baseTileW - dw) / 2,
              ty + (baseTileH - dh) / 2,
              dw,
              dh,
            );
          } else {
            const scaleFactor = Math.min(baseTileW / iw, baseTileH / ih);
            const dw = iw * scaleFactor;
            const dh = ih * scaleFactor;
            ctx.drawImage(
              loadedImg,
              tx + (baseTileW - dw) / 2,
              ty + (baseTileH - dh) / 2,
              dw,
              dh,
            );
          }
        }
      } else {
        // Text-only card OR graceful CORS fallback tile
        const cardBg = item.bgColor || '#1E293B';
        ctx.fillStyle = cardBg;
        ctx.fillRect(tx, ty, baseTileW, baseTileH);
        const ink = item.textColor || getContrastTextColor(cardBg);
        ctx.fillStyle = ink;
        ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const wrapped = wrapTextLines(ctx, item.name, baseTileW - 14).slice(0, 4);
        const lh = 16;
        let cy = ty + baseTileH / 2 - (wrapped.length * lh) / 2 + lh / 2;
        for (const wline of wrapped) {
          ctx.fillText(wline, tx + baseTileW / 2, cy, baseTileW - 12);
          cy += lh;
        }
      }

      // Captions
      if (boardConfig.captionMode === 'below') {
        ctx.fillStyle =
          boardConfig.boardTheme === 'light' ? '#E2E8F0' : '#0F172A';
        ctx.fillRect(tx, ty + baseTileH, baseTileW, captionExtraH);
        ctx.fillStyle =
          boardConfig.boardTheme === 'light' ? '#0F172A' : '#F1F5F9';
        ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.name, tx + baseTileW / 2, ty + baseTileH + captionExtraH / 2, baseTileW - 8);
      } else if (boardConfig.captionMode === 'overlay' && item.kind === 'image' && loadedImg) {
        const grad = ctx.createLinearGradient(0, ty + baseTileH - 34, 0, ty + baseTileH);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.82)');
        ctx.fillStyle = grad;
        ctx.fillRect(tx, ty + baseTileH - 34, baseTileW, 34);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.name, tx + baseTileW / 2, ty + baseTileH - 13, baseTileW - 8);
      }

      ctx.restore();
    });

    ctx.restore();
    cursorY += rowHeight + rowGap;
  }

  // Optional watermark
  if (boardConfig.showWatermark) {
    ctx.fillStyle = palette.watermark;
    ctx.font = '500 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Created with TierForge Studio', width - paddingX, totalHeight - 12);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas PNG encoding failed'))),
      'image/png',
      1.0,
    );
  });

  return { blob, fallbackTextCount };
}

export async function downloadBoardPng(state: TierBoardState): Promise<{ fallbackTextCount: number }> {
  const { blob, fallbackTextCount } = await renderBoardToPngBlob(state);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (state.boardConfig.title || 'tier-list')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  a.href = url;
  a.download = `${safeName || 'tier-list'}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { fallbackTextCount };
}

export async function copyBoardPngToClipboard(
  state: TierBoardState,
): Promise<{ fallbackTextCount: number }> {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    throw new Error('Clipboard image copying is not supported in this browser.');
  }
  const { blob, fallbackTextCount } = await renderBoardToPngBlob(state);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  return { fallbackTextCount };
}
