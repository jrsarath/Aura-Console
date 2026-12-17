import QRCode from 'qrcode';

export interface LabelRenderContext {
  device: {
    publicDeviceId: string;
    serialNumber: string | null;
    macAddress: string | null;
  };
  product: {
    code: string;
    name: string;
  };
  hardwareRevision: {
    code: string;
  };
  matter: {
    qrPayload: string | null;
    formattedManualCode: string | null;
  };
  isTestFixture: boolean;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates an inline SVG `<g>` containing a crisp `<path>` for the QR matrix (zero external calls).
 */
export function buildQrSvgGroup(payload: string, sizePx = 80): string {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const modules = qr.modules;
  const count = modules.size;
  const quiet = 2;
  const total = count + quiet * 2;
  const cell = sizePx / total;

  const parts: string[] = [];
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (modules.get(row, col)) {
        const x = ((col + quiet) * cell).toFixed(3);
        const y = ((row + quiet) * cell).toFixed(3);
        const s = cell.toFixed(3);
        parts.push(`M${x},${y}h${s}v${s}h-${s}z`);
      }
    }
  }

  return `<g data-matter-qr="true"><rect width="${sizePx}" height="${sizePx}" fill="#ffffff"/><path d="${parts.join('')}" fill="#000000"/></g>`;
}

export function renderLabelSvg(
  svgTemplate: string,
  ctx: LabelRenderContext,
): { svg: string; watermarkApplied: boolean } {
  const watermarkText = ctx.isTestFixture ? 'TEST FIXTURE — NOT FOR PRODUCTION' : '';
  const values: Record<string, string> = {
    'device.publicDeviceId': escapeXml(ctx.device.publicDeviceId),
    'device.serialNumber': escapeXml(ctx.device.serialNumber ?? '—'),
    'device.macAddress': escapeXml(ctx.device.macAddress ?? '—'),
    'product.code': escapeXml(ctx.product.code),
    'product.name': escapeXml(ctx.product.name),
    'hardwareRevision.code': escapeXml(ctx.hardwareRevision.code),
    'matter.qrPayload': escapeXml(ctx.matter.qrPayload ?? ''),
    'matter.manualCode': escapeXml(ctx.matter.formattedManualCode ?? '—'),
    'matter.qr': ctx.matter.qrPayload ? buildQrSvgGroup(ctx.matter.qrPayload, 80) : '',
    'label.previewWatermark': escapeXml(watermarkText),
  };

  let rendered = svgTemplate.replace(/\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g, (_match, key: string) => {
    return values[key] ?? '';
  });

  let watermarkApplied = false;
  if (ctx.isTestFixture) {
    watermarkApplied = true;
    if (!svgTemplate.includes('label.previewWatermark')) {
      rendered = rendered.replace(
        /<\/svg>\s*$/i,
        `<text x="50%" y="95%" text-anchor="middle" font-family="sans-serif" font-size="6" fill="#dc2626" font-weight="bold">TEST FIXTURE — NOT FOR PRODUCTION</text></svg>`,
      );
    }
  }

  return { svg: rendered, watermarkApplied };
}

/**
 * ★14 Composes multiple rendered single-device SVGs into a printable sheet SVG.
 */
export function composeBatchSheetSvg(
  labels: Array<{ svg: string; widthMm: number; heightMm: number }>,
  layout: { columns: number; rows: number; gapMm: number },
): string {
  const first = labels[0];
  if (!first) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>';
  }
  const cellW = first.widthMm;
  const cellH = first.heightMm;
  const sheetW = layout.columns * cellW + Math.max(0, layout.columns - 1) * layout.gapMm;
  const sheetH = layout.rows * cellH + Math.max(0, layout.rows - 1) * layout.gapMm;

  const tiles = labels.map((label, idx) => {
    const col = idx % layout.columns;
    const row = Math.floor(idx / layout.columns);
    const x = col * (cellW + layout.gapMm);
    const y = row * (cellH + layout.gapMm);
    const inner = label.svg
      .replace(/^<\?xml[^>]*\?>\s*/i, '')
      .replace(/^<svg[^>]*>/i, '')
      .replace(/<\/svg>\s*$/i, '');
    return `<g transform="translate(${x},${y})">${inner}</g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}mm" height="${sheetH}mm" viewBox="0 0 ${sheetW} ${sheetH}">${tiles.join('')}</svg>`;
}
