import React, { useMemo } from 'react';
import { parseRichHtmlToSafeNodes, SafeRichNode } from '../utils/richText';

interface RichTextViewProps {
  html?: string;
  fallbackText?: string;
  resolveText?: (text: string) => string;
  baseStyle?: React.CSSProperties;
  className?: string;
}

function getDefaultElementClass(tag: string): string | undefined {
  switch (tag) {
    case 'h1':
      return 'text-xl font-bold leading-snug mb-2';
    case 'h2':
      return 'text-lg font-bold leading-snug mb-1.5';
    case 'h3':
      return 'text-base font-semibold leading-snug mb-1.5';
    case 'h4':
    case 'h5':
    case 'h6':
      return 'text-sm font-semibold leading-snug mb-1';
    case 'p':
      return 'mb-1.5 last:mb-0 leading-relaxed';
    case 'ul':
      return 'list-disc pl-5 mb-2 space-y-1';
    case 'ol':
      return 'list-decimal pl-5 mb-2 space-y-1';
    case 'li':
      return 'leading-relaxed';
    case 'blockquote':
      return 'border-l-[3px] border-[#CBD5E1] pl-3 py-0.5 my-2 text-[#475569] bg-[#F8FAFC]/80 rounded-r';
    case 'pre':
      return 'bg-[#F1F5F9] text-[#0F172A] rounded-lg p-2.5 my-2 text-xs font-mono overflow-x-auto whitespace-pre-wrap';
    case 'code':
      return 'bg-[#F1F5F9] text-[#0F172A] px-1 py-0.5 rounded text-[0.9em] font-mono';
    case 'hr':
      return 'border-t border-[#CBD5E1] my-2.5';
    case 'a':
      return 'text-[#2563EB] underline underline-offset-2 hover:text-[#1D4ED8]';
    case 'table':
      return 'w-full border-collapse my-2 text-xs';
    case 'th':
      return 'border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-1.5 font-semibold text-left';
    case 'td':
      return 'border border-[#E2E8F0] px-2 py-1.5 align-top';
    case 'img':
      return 'max-w-full h-auto rounded-lg my-1.5 inline-block';
    case 'mark':
      return 'bg-[#FEF08A] px-0.5 rounded-xs';
    default:
      return undefined;
  }
}

function renderSafeNode(
  node: SafeRichNode,
  key: string,
  resolveText?: (text: string) => string
): React.ReactNode {
  if (node.kind === 'text') {
    return resolveText ? resolveText(node.text) : node.text;
  }

  const props: Record<string, unknown> = {
    key,
    className: getDefaultElementClass(node.tag),
  };

  if (node.style) {
    props.style = node.style;
  }

  if (node.tag === 'a' && node.href) {
    props.href = node.href;
    props.target = '_blank';
    props.rel = 'noopener noreferrer';
  }

  if (node.tag === 'img' && node.src) {
    props.src = node.src;
    props.alt = node.alt || '';
    props.draggable = false;
  }

  if (node.colSpan) props.colSpan = node.colSpan;
  if (node.rowSpan) props.rowSpan = node.rowSpan;

  if (node.tag === 'br' || node.tag === 'hr' || node.tag === 'img') {
    return React.createElement(node.tag, props);
  }

  const children = node.children.map((child, idx) =>
    renderSafeNode(child, `${key}-${idx}`, resolveText)
  );

  return React.createElement(node.tag, props, children.length > 0 ? children : undefined);
}

export const RichTextView: React.FC<RichTextViewProps> = ({
  html,
  fallbackText,
  resolveText,
  baseStyle,
  className = '',
}) => {
  const safeNodes = useMemo(() => parseRichHtmlToSafeNodes(html || ''), [html]);

  if (safeNodes.length === 0) {
    const text = resolveText && fallbackText ? resolveText(fallbackText) : fallbackText || '';
    return (
      <div style={baseStyle} className={`leading-relaxed whitespace-pre-wrap break-words ${className}`}>
        {text}
      </div>
    );
  }

  return (
    <div style={baseStyle} className={`leading-relaxed break-words ${className}`}>
      {safeNodes.map((node, idx) => renderSafeNode(node, `rt-${idx}`, resolveText))}
    </div>
  );
};
