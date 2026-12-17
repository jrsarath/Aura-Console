import { describe, expect, it } from 'vitest';
import { renderLabelSvg } from '@/modules/labelStudio/svgRenderer';
import { validateSvgTemplate } from '@/modules/labelStudio/svgSanitizer';

const XSS_AND_XXE_CORPUS = [
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><rect onclick="alert(1)" width="10" height="10"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></body></foreignObject></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><iframe src="https://evil.example"></iframe></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/tracker.png"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><image href="data:text/html,<script>alert(1)</script>"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml,<svg onload=alert(1)>"/></svg>',
  '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"><text>&xxe;</text></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="href" values="javascript:alert(1)"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><set attributeName="onmouseover" to="alert(1)"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.example/a.svg#x"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><rect style="background:url(https://evil.example/x)"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><text>{{device.secretPasscode}}</text></svg>',
  '<html><body>not svg</body></html>',
];

describe('M16 SVG sanitizer & renderer (Spec §5.3)', () => {
  it('rejects every XSS, XXE, external URL, and unallowlisted variable payload', () => {
    for (const payload of XSS_AND_XXE_CORPUS) {
      expect(() => validateSvgTemplate(payload), `Should reject: ${payload}`).toThrow();
    }
  });

  it('escapes XML special characters in product name, embeds inline QR path, and forces fixture watermark', () => {
    const template =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120"><g>{{matter.qr}}</g><text>{{product.name}}</text></svg>';
    const validated = validateSvgTemplate(template);
    expect(validated.variablesUsed).toEqual(['matter.qr', 'product.name']);

    const { svg, watermarkApplied } = renderLabelSvg(template, {
      device: { publicDeviceId: 'SEN-000001', serialNumber: 'SN1', macAddress: 'AA:BB:CC:DD:EE:FF' },
      product: { code: 'SEN', name: '<script>alert("xss")</script>' },
      hardwareRevision: { code: 'REV-A' },
      matter: { qrPayload: 'MT:Y.K9042C00KA0648G00', formattedManualCode: '3497-011-2332' },
      isTestFixture: true,
    });

    expect(watermarkApplied).toBe(true);
    expect(svg).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('data-matter-qr="true"');
    expect(svg).toContain('TEST FIXTURE — NOT FOR PRODUCTION');
  });
});
