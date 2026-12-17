import { HttpStatus } from '@nestjs/common';
import { DOMParser } from '@xmldom/xmldom';
import { ApiException } from '@/common/errors/apiException';

export const MAX_SVG_TEMPLATE_BYTES = 256 * 1024;

export const ALLOWED_LABEL_VARIABLES = [
  'device.publicDeviceId',
  'device.serialNumber',
  'device.macAddress',
  'product.code',
  'product.name',
  'hardwareRevision.code',
  'matter.qr',
  'matter.manualCode',
  'matter.qrPayload',
  'label.previewWatermark',
] as const;

const ALLOWED_VAR_SET = new Set<string>(ALLOWED_LABEL_VARIABLES);

const FORBIDDEN_ELEMENTS = new Set<string>([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'applet',
  'audio',
  'video',
  'link',
  'meta',
  'base',
  'form',
  'input',
  'button',
  'animate',
  'set',
  'animatemotion',
  'animatetransform',
  'animatecolor',
  'handler',
  'listener',
  'use',
]);

const URL_ATTRS = new Set<string>(['href', 'xlink:href', 'src', 'action', 'formaction', 'poster']);

const DANGEROUS_URI_PATTERN =
  /^\s*(javascript:|vbscript:|data\s*:\s*text\/html|data\s*:\s*image\/svg|https?:|file:|\/\/)/i;

const DANGEROUS_STYLE_PATTERN = /(expression\s*\(|javascript:|vbscript:|url\s*\(|@import)/i;

const VARIABLE_TOKEN_PATTERN = /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g;

export interface SanitizedTemplateResult {
  variablesUsed: string[];
}

interface DomNodeLike {
  nodeType: number;
  nodeName: string;
  attributes?: { length: number; item(i: number): { name: string; value: string } | null };
  childNodes?: { length: number; item(i: number): DomNodeLike | null };
}

function walkNode(node: DomNodeLike, errors: string[]): void {
  // Element node = 1
  if (node.nodeType === 1) {
    const tagName = node.nodeName.toLowerCase().replace(/^.*:/, '');
    if (FORBIDDEN_ELEMENTS.has(tagName)) {
      errors.push(`Forbidden SVG element <${tagName}>`);
      return;
    }

    if (node.attributes) {
      for (let i = 0; i < node.attributes.length; i += 1) {
        const attr = node.attributes.item(i);
        if (!attr) continue;
        const nameLower = attr.name.toLowerCase();
        const val = attr.value;

        if (nameLower.startsWith('on')) {
          errors.push(`Forbidden event handler attribute "${attr.name}"`);
        }
        if (URL_ATTRS.has(nameLower) && DANGEROUS_URI_PATTERN.test(val)) {
          errors.push(`Forbidden URL value in attribute "${attr.name}"`);
        }
        if (nameLower === 'style' && DANGEROUS_STYLE_PATTERN.test(val)) {
          errors.push('Forbidden CSS expression or external URL in style attribute');
        }
        if (/javascript:|vbscript:|data\s*:\s*text\/html/i.test(val)) {
          errors.push(`Forbidden protocol in attribute "${attr.name}"`);
        }
      }
    }
  }

  // Processing instruction (7) or DocumentType (10)
  if (node.nodeType === 7 || node.nodeType === 10) {
    errors.push(`Forbidden XML construct (${node.nodeName})`);
  }

  if (node.childNodes) {
    for (let i = 0; i < node.childNodes.length; i += 1) {
      const child = node.childNodes.item(i);
      if (child) walkNode(child, errors);
    }
  }
}

/**
 * Parses and validates an SVG label template using a real XML parser (@xmldom/xmldom).
 * Rejects XXE/DOCTYPE, XSS elements, event handlers, external URLs, and unallowlisted tokens.
 */
export function validateSvgTemplate(svgContent: string): SanitizedTemplateResult {
  const byteSize = Buffer.byteLength(svgContent, 'utf8');
  if (byteSize === 0 || byteSize > MAX_SVG_TEMPLATE_BYTES) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      `SVG template must be between 1 and ${MAX_SVG_TEMPLATE_BYTES} bytes`,
    );
  }

  if (/<!DOCTYPE/i.test(svgContent) || /<!ENTITY/i.test(svgContent)) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      'SVG template must not contain DOCTYPE or ENTITY declarations',
    );
  }

  const parseErrors: string[] = [];
  const parser = new DOMParser({
    onError: (level, msg) => {
      if (level === 'error' || level === 'fatalError') {
        parseErrors.push(String(msg));
      }
    },
  });

  const doc = parser.parseFromString(svgContent, 'image/svg+xml');
  if (parseErrors.length > 0 || !doc || !doc.documentElement) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      `Invalid SVG XML: ${parseErrors[0] ?? 'missing root element'}`,
    );
  }

  const rootTag = doc.documentElement.nodeName.toLowerCase().replace(/^.*:/, '');
  if (rootTag !== 'svg') {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      `SVG template root element must be <svg> (got <${rootTag}>)`,
    );
  }

  const securityErrors: string[] = [];
  walkNode(doc as unknown as DomNodeLike, securityErrors);
  if (securityErrors.length > 0) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      `SVG template failed security sanitization: ${securityErrors[0]}`,
      { details: { violations: securityErrors } },
    );
  }

  const variablesUsed = new Set<string>();
  const unknownVars: string[] = [];
  for (const match of svgContent.matchAll(VARIABLE_TOKEN_PATTERN)) {
    const token = match[1]!;
    if (!ALLOWED_VAR_SET.has(token)) {
      unknownVars.push(token);
    } else {
      variablesUsed.add(token);
    }
  }

  if (unknownVars.length > 0) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      `Unsupported template variable(s): ${unknownVars.join(', ')}`,
    );
  }

  return { variablesUsed: Array.from(variablesUsed).sort() };
}
