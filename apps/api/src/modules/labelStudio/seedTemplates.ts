export interface SeedLabelTemplateSpec {
  templateId: string;
  version: number;
  name: string;
  description: string;
  widthMm: number;
  heightMm: number;
  svgContent: string;
}

export const BUILTIN_LABEL_TEMPLATES: readonly SeedLabelTemplateSpec[] = [
  {
    templateId: 'matter-standard-box',
    version: 1,
    name: 'Matter Standard Box Label (60×40mm)',
    description: 'Standard retail/box label with Matter QR code, manual pairing code, product name, and serial.',
    widthMm: 60,
    heightMm: 40,
    svgContent: `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="40mm" viewBox="0 0 240 160">
  <rect x="1" y="1" width="238" height="158" rx="6" fill="#ffffff" stroke="#111827" stroke-width="1.5"/>
  <g transform="translate(12,24)">{{matter.qr}}</g>
  <text x="104" y="32" font-family="sans-serif" font-size="11" font-weight="bold" fill="#111827">{{product.name}}</text>
  <text x="104" y="50" font-family="monospace" font-size="9" fill="#374151">ID: {{device.publicDeviceId}}</text>
  <text x="104" y="66" font-family="monospace" font-size="9" fill="#374151">SN: {{device.serialNumber}}</text>
  <text x="104" y="82" font-family="monospace" font-size="9" fill="#374151">REV: {{hardwareRevision.code}}</text>
  <text x="104" y="104" font-family="monospace" font-size="11" font-weight="bold" fill="#111827">{{matter.manualCode}}</text>
  <text x="120" y="148" text-anchor="middle" font-family="sans-serif" font-size="8" font-weight="bold" fill="#dc2626">{{label.previewWatermark}}</text>
</svg>`,
  },
  {
    templateId: 'matter-compact-device',
    version: 1,
    name: 'Matter Compact Device Label (30×20mm)',
    description: 'Compact chassis label with Matter QR code, manual code, and public device ID.',
    widthMm: 30,
    heightMm: 20,
    svgContent: `<svg xmlns="http://www.w3.org/2000/svg" width="30mm" height="20mm" viewBox="0 0 180 120">
  <rect x="1" y="1" width="178" height="118" rx="4" fill="#ffffff" stroke="#111827" stroke-width="1"/>
  <g transform="translate(8,14)">{{matter.qr}}</g>
  <text x="96" y="34" font-family="monospace" font-size="9" font-weight="bold" fill="#111827">{{device.publicDeviceId}}</text>
  <text x="96" y="54" font-family="monospace" font-size="9" fill="#111827">{{matter.manualCode}}</text>
  <text x="96" y="74" font-family="monospace" font-size="8" fill="#4b5563">{{product.code}}</text>
  <text x="90" y="110" text-anchor="middle" font-family="sans-serif" font-size="7" font-weight="bold" fill="#dc2626">{{label.previewWatermark}}</text>
</svg>`,
  },
];
