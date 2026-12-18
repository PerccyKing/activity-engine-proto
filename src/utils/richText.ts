import React from 'react';

export interface SafeRichElementNode {
  kind: 'element';
  tag: string;
  style?: React.CSSProperties;
  href?: string;
  src?: string;
  alt?: string;
  colSpan?: number;
  rowSpan?: number;
  children: SafeRichNode[];
}

export interface SafeRichTextNode {
  kind: 'text';
  text: string;
}

export type SafeRichNode = SafeRichElementNode | SafeRichTextNode;

const FORBIDDEN_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'meta',
  'link',
  'base',
  'title',
  'head',
  'noscript',
  'svg',
  'math',
  'template',
  'audio',
  'video',
  'source',
  'canvas',
  'frame',
  'frameset',
]);

const ALLOWED_TAGS = new Set([
  'p',
  'div',
  'br',
  'span',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'ins',
  'mark',
  'small',
  'sub',
  'sup',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'hr',
  'a',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'img',
]);

const ALLOWED_CSS_PROPS: Record<string, keyof React.CSSProperties> = {
  color: 'color',
  'background-color': 'backgroundColor',
  background: 'background',
  'font-size': 'fontSize',
  'font-weight': 'fontWeight',
  'font-style': 'fontStyle',
  'font-family': 'fontFamily',
  'text-decoration': 'textDecoration',
  'text-decoration-line': 'textDecorationLine',
  'text-decoration-color': 'textDecorationColor',
  'text-align': 'textAlign',
  'line-height': 'lineHeight',
  'letter-spacing': 'letterSpacing',
  margin: 'margin',
  'margin-top': 'marginTop',
  'margin-bottom': 'marginBottom',
  'margin-left': 'marginLeft',
  'margin-right': 'marginRight',
  padding: 'padding',
  'padding-top': 'paddingTop',
  'padding-bottom': 'paddingBottom',
  'padding-left': 'paddingLeft',
  'padding-right': 'paddingRight',
  border: 'border',
  'border-top': 'borderTop',
  'border-bottom': 'borderBottom',
  'border-left': 'borderLeft',
  'border-right': 'borderRight',
  'border-radius': 'borderRadius',
  'list-style-type': 'listStyleType',
  'white-space': 'whiteSpace',
  'vertical-align': 'verticalAlign',
  'text-indent': 'textIndent',
  'max-width': 'maxWidth',
  width: 'width',
};

const DANGEROUS_CSS_VALUE_RE =
  /url\s*\(|expression\s*\(|@import|javascript:|vbscript:|data:|behavior\s*:|-moz-binding|<\/?style|<!--/i;

function sanitizeCssValue(prop: string, rawVal: string): string | null {
  const cleaned = rawVal.replace(/!important/gi, '').trim();
  if (!cleaned || cleaned.length > 220) return null;
  if (DANGEROUS_CSS_VALUE_RE.test(cleaned)) return null;

  if (prop === 'background') {
    // Allow solid colors or safe linear-gradient without url()
    if (/^(#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|transparent|inherit|linear-gradient\([^)]+\)|[a-z]+)$/i.test(cleaned)) {
      return cleaned;
    }
    return null;
  }

  if (prop === 'width' || prop === 'max-width') {
    if (/^(\d+(\.\d+)?(px|%|em|rem)|auto|100%)$/i.test(cleaned)) {
      return cleaned;
    }
    return null;
  }

  if (prop === 'font-family') {
    // Keep clean font family names without quotes breaking HTML serialization
    const safeFont = cleaned.replace(/[<>;"\\]/g, '').trim();
    return safeFont || null;
  }

  return cleaned;
}

function parseStyleString(styleAttr: string | null): {
  cssObject?: React.CSSProperties;
  cssString: string;
} {
  if (!styleAttr) return { cssString: '' };
  const cssObj: Record<string, string> = {};
  const pairs: string[] = [];

  const declarations = styleAttr.split(';');
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    const reactKey = ALLOWED_CSS_PROPS[prop];
    if (!reactKey) continue;
    const safeVal = sanitizeCssValue(prop, val);
    if (!safeVal) continue;
    cssObj[reactKey] = safeVal;
    pairs.push(`${prop}:${safeVal}`);
  }

  return {
    cssObject: pairs.length > 0 ? (cssObj as React.CSSProperties) : undefined,
    cssString: pairs.join(';'),
  };
}

function sanitizeHref(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeImgSrc(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function legacyFontSizeToPx(sizeAttr: string | null): string | null {
  if (!sizeAttr) return null;
  const map: Record<string, string> = {
    '1': '11px',
    '2': '13px',
    '3': '15px',
    '4': '18px',
    '5': '22px',
    '6': '26px',
    '7': '32px',
  };
  return map[sizeAttr.trim()] || null;
}

function clampSpan(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 2) return undefined;
  return Math.min(20, n);
}

function walkDomNodeToSafeNodes(node: Node): SafeRichNode[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent || '';
    if (!text) return [];
    return [{ kind: 'text', text }];
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return [];
  }

  const el = node as Element;
  let tag = el.tagName.toLowerCase();

  if (FORBIDDEN_TAGS.has(tag)) {
    return [];
  }

  // Normalize deprecated formatting tags while preserving their visual styles
  let extraStyle = '';
  if (tag === 'font') {
    tag = 'span';
    const color = el.getAttribute('color');
    const face = el.getAttribute('face');
    const sizePx = legacyFontSizeToPx(el.getAttribute('size'));
    if (color) extraStyle += `color:${color};`;
    if (face) extraStyle += `font-family:${face};`;
    if (sizePx) extraStyle += `font-size:${sizePx};`;
  } else if (tag === 'strike') {
    tag = 's';
  } else if (tag === 'center') {
    tag = 'div';
    extraStyle += 'text-align:center;';
  }

  // Honor legacy align attribute on paragraphs/headings/cells
  const alignAttr = el.getAttribute('align');
  if (alignAttr && /^(left|center|right|justify)$/i.test(alignAttr.trim())) {
    extraStyle += `text-align:${alignAttr.trim().toLowerCase()};`;
  }

  const children: SafeRichNode[] = [];
  el.childNodes.forEach((child) => {
    children.push(...walkDomNodeToSafeNodes(child));
  });

  if (!ALLOWED_TAGS.has(tag)) {
    // Preserve readable children of unknown semantic wrappers (section, article, o:p, etc.)
    return children;
  }

  const combinedStyleAttr = `${extraStyle}${el.getAttribute('style') || ''}`;
  const { cssObject } = parseStyleString(combinedStyleAttr);

  if (tag === 'img') {
    const safeSrc = sanitizeImgSrc(el.getAttribute('src'));
    if (!safeSrc) return [];
    const safeAlt = (el.getAttribute('alt') || '').slice(0, 120);
    return [
      {
        kind: 'element',
        tag: 'img',
        src: safeSrc,
        alt: safeAlt,
        style: cssObject,
        children: [],
      },
    ];
  }

  if (tag === 'br' || tag === 'hr') {
    return [
      {
        kind: 'element',
        tag,
        style: cssObject,
        children: [],
      },
    ];
  }

  const elemNode: SafeRichElementNode = {
    kind: 'element',
    tag,
    style: cssObject,
    children,
  };

  if (tag === 'a') {
    const safeHref = sanitizeHref(el.getAttribute('href'));
    if (safeHref) {
      elemNode.href = safeHref;
    } else {
      elemNode.tag = 'span';
    }
  }

  if (tag === 'td' || tag === 'th') {
    elemNode.colSpan = clampSpan(el.getAttribute('colspan'));
    elemNode.rowSpan = clampSpan(el.getAttribute('rowspan'));
  }

  return [elemNode];
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function camelToKebab(key: string): string {
  return key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function serializeStyleObject(style?: React.CSSProperties): string {
  if (!style) return '';
  const parts: string[] = [];
  for (const [k, v] of Object.entries(style)) {
    if (v === undefined || v === null || v === '') continue;
    parts.push(`${camelToKebab(k)}:${String(v)}`);
  }
  return parts.join(';');
}

function serializeSafeNodesToHtml(nodes: SafeRichNode[]): string {
  return nodes
    .map((node) => {
      if (node.kind === 'text') {
        return escapeHtmlText(node.text);
      }
      const attrs: string[] = [];
      const styleStr = serializeStyleObject(node.style);
      if (styleStr) attrs.push(`style="${escapeHtmlAttr(styleStr)}"`);
      if (node.href) attrs.push(`href="${escapeHtmlAttr(node.href)}"`);
      if (node.src) attrs.push(`src="${escapeHtmlAttr(node.src)}"`);
      if (node.alt) attrs.push(`alt="${escapeHtmlAttr(node.alt)}"`);
      if (node.colSpan) attrs.push(`colspan="${node.colSpan}"`);
      if (node.rowSpan) attrs.push(`rowspan="${node.rowSpan}"`);

      const attrPart = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
      if (node.tag === 'br' || node.tag === 'hr' || node.tag === 'img') {
        return `<${node.tag}${attrPart} />`;
      }
      return `<${node.tag}${attrPart}>${serializeSafeNodesToHtml(node.children)}</${node.tag}>`;
    })
    .join('');
}

export function parseRichHtmlToSafeNodes(rawHtml: string): SafeRichNode[] {
  if (!rawHtml || !rawHtml.trim()) return [];
  if (typeof DOMParser === 'undefined') {
    return [{ kind: 'text', text: rawHtml.replace(/<[^>]+>/g, '') }];
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const nodes: SafeRichNode[] = [];
  doc.body.childNodes.forEach((child) => {
    nodes.push(...walkDomNodeToSafeNodes(child));
  });
  return nodes;
}

export function sanitizeRichHtml(rawHtml: string): string {
  const safeNodes = parseRichHtmlToSafeNodes(rawHtml);
  return serializeSafeNodesToHtml(safeNodes).trim();
}

export function plainTextToRichHtml(plainText: string): string {
  const normalized = plainText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';
  const paragraphs = normalized.split(/\n{2,}/);
  return paragraphs
    .map((para) => {
      const lines = para.split('\n').map((line) => escapeHtmlText(line));
      return `<p>${lines.join('<br />')}</p>`;
    })
    .join('');
}

export function extractPlainTextFromHtml(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
}

export function hasRichFormatting(rawHtml: string): boolean {
  if (!rawHtml || !rawHtml.trim()) return false;
  return /<(strong|b|em|i|u|s|del|mark|h[1-6]|ul|ol|li|blockquote|table|tr|td|th|a|img|hr|span|font|div|p)\b[^>]*?(style=|color=|href=|src=|>)/i.test(
    rawHtml
  );
}

/**
 * Safely populates an existing HTMLElement (such as a contentEditable editor)
 * using explicit DOM element/text-node creation from the sanitized AST,
 * avoiding raw innerHTML assignment of untrusted strings.
 */
export function mountSafeNodesIntoElement(target: HTMLElement, rawHtml: string): void {
  const safeNodes = parseRichHtmlToSafeNodes(rawHtml);
  const frag = target.ownerDocument.createDocumentFragment();
  safeNodes.forEach((n) => {
    frag.appendChild(createDomNodeFromSafeNode(target.ownerDocument, n));
  });
  target.replaceChildren(frag);
}

export function createDomFragmentFromSafeHtml(doc: Document, rawHtml: string): DocumentFragment {
  const safeNodes = parseRichHtmlToSafeNodes(rawHtml);
  const frag = doc.createDocumentFragment();
  safeNodes.forEach((n) => {
    frag.appendChild(createDomNodeFromSafeNode(doc, n));
  });
  return frag;
}

function createDomNodeFromSafeNode(doc: Document, node: SafeRichNode): Node {
  if (node.kind === 'text') {
    return doc.createTextNode(node.text);
  }
  const el = doc.createElement(node.tag);
  const styleStr = serializeStyleObject(node.style);
  if (styleStr) {
    el.setAttribute('style', styleStr);
  }
  if (node.href) {
    el.setAttribute('href', node.href);
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener noreferrer');
  }
  if (node.src) {
    el.setAttribute('src', node.src);
  }
  if (node.alt) {
    el.setAttribute('alt', node.alt);
  }
  if (node.colSpan) {
    el.setAttribute('colspan', String(node.colSpan));
  }
  if (node.rowSpan) {
    el.setAttribute('rowspan', String(node.rowSpan));
  }
  node.children.forEach((child) => {
    el.appendChild(createDomNodeFromSafeNode(doc, child));
  });
  return el;
}

/**
 * Estimates an appropriate initial pixel height for pasted rich text
 * so blocks and elastic modal/drawer heights immediately display the full content.
 */
export function estimateRichTextHeight(html: string, containerWidthPx = 320): number {
  const safeNodes = parseRichHtmlToSafeNodes(html);
  const plain = extractPlainTextFromHtml(html);
  const charsPerLine = Math.max(14, Math.floor((containerWidthPx - 32) / 14));
  const textLines = Math.max(1, Math.ceil(plain.length / charsPerLine));

  let blockBreaks = 0;
  let imageCount = 0;
  let tableRows = 0;
  let headingCount = 0;

  const inspect = (nodes: SafeRichNode[]) => {
    for (const n of nodes) {
      if (n.kind === 'element') {
        if (['p', 'div', 'li', 'blockquote', 'pre', 'br'].includes(n.tag)) blockBreaks += 1;
        if (/^h[1-6]$/.test(n.tag)) headingCount += 1;
        if (n.tag === 'img') imageCount += 1;
        if (n.tag === 'tr') tableRows += 1;
        inspect(n.children);
      }
    }
  };
  inspect(safeNodes);

  const estimated =
    36 +
    textLines * 22 +
    Math.min(blockBreaks, 18) * 10 +
    headingCount * 14 +
    tableRows * 28 +
    imageCount * 140;

  return Math.max(96, Math.min(560, Math.round(estimated)));
}
