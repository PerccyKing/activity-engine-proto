import React, { useEffect, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ClipboardPaste,
  Eraser,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Strikethrough,
  Underline,
} from 'lucide-react';
import {
  createDomFragmentFromSafeHtml,
  extractPlainTextFromHtml,
  mountSafeNodesIntoElement,
  plainTextToRichHtml,
  sanitizeRichHtml,
} from '../utils/richText';

interface RichTextEditorProps {
  value: string;
  onChange: (nextHtml: string, plainText: string) => void;
  onAutoFitHeight?: () => void;
  placeholder?: string;
}

const TEXT_COLORS = ['#0F172A', '#334155', '#DC2626', '#EA580C', '#D97706', '#059669', '#2563EB', '#7C3AED'];
const HIGHLIGHT_COLORS = ['transparent', '#FEF08A', '#FED7AA', '#FECACA', '#BBF7D0', '#BFDBFE', '#E9D5FF'];

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  onAutoFitHeight,
  placeholder = '直接在此处 Ctrl+V / ⌘V 粘贴微信、飞书、Notion、Word 或网页富文本，自动保留原有样式…',
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastCommittedHtmlRef = useRef<string>('');

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const normalized = sanitizeRichHtml(value || '');
    if (normalized === lastCommittedHtmlRef.current) return;
    lastCommittedHtmlRef.current = normalized;
    mountSafeNodesIntoElement(el, normalized);
  }, [value]);

  const emitCurrentContent = () => {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeRichHtml(el.innerHTML);
    lastCommittedHtmlRef.current = sanitized;
    onChange(sanitized, extractPlainTextFromHtml(sanitized));
  };

  const applyCommand = (command: string, commandValue?: string) => {
    editorRef.current?.focus();
    try {
      document.execCommand(command, false, commandValue);
    } catch {
      // Ignore unsupported formatting commands in restricted browsers
    }
    emitCurrentContent();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = editorRef.current;
    if (!el) return;

    const rawHtml = e.clipboardData.getData('text/html');
    const rawPlain = e.clipboardData.getData('text/plain');

    const safeHtml =
      rawHtml && rawHtml.trim()
        ? sanitizeRichHtml(rawHtml)
        : plainTextToRichHtml(rawPlain || '');

    if (!safeHtml) return;

    const frag = createDomFragmentFromSafeHtml(el.ownerDocument, safeHtml);
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const lastNode = frag.lastChild;
      range.insertNode(frag);
      if (lastNode) {
        const nextRange = el.ownerDocument.createRange();
        nextRange.setStartAfter(lastNode);
        nextRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }
    } else {
      el.appendChild(frag);
    }

    emitCurrentContent();
    if (onAutoFitHeight) {
      window.requestAnimationFrame(() => onAutoFitHeight());
    }
  };

  const isEmpty = !extractPlainTextFromHtml(value || '') && !/<img\b/i.test(value || '');

  return (
    <div className="space-y-2">
      {/* Compact Formatting Toolbar */}
      <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 space-y-1.5">
        <div className="flex flex-wrap items-center gap-0.5">
          <button
            type="button"
            title="加粗"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('bold');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="斜体"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('italic');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="下划线"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('underline');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="删除线"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('strikeThrough');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-[#E2E8F0] mx-1" />

          <button
            type="button"
            title="左对齐"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('justifyLeft');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="居中对齐"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('justifyCenter');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="右对齐"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('justifyRight');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-[#E2E8F0] mx-1" />

          <button
            type="button"
            title="无序列表"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('insertUnorderedList');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="有序列表"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('insertOrderedList');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="清除选中格式"
            onMouseDown={(e) => {
              e.preventDefault();
              applyCommand('removeFormat');
            }}
            className="p-1.5 rounded text-[#334155] hover:bg-white hover:text-[#0F172A] cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Color & Highlight Swatches */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0]/70">
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#64748B] mr-0.5">字色</span>
            {TEXT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                title={`文字颜色 ${c}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyCommand('foreColor', c);
                }}
                style={{ backgroundColor: c }}
                className="w-3.5 h-3.5 rounded-full border border-[#CBD5E1] cursor-pointer hover:scale-110 transition-transform"
              />
            ))}
          </div>
          <div className="flex items-center gap-1">
            <Highlighter className="w-3 h-3 text-[#64748B]" />
            {HIGHLIGHT_COLORS.map((bg) => (
              <button
                key={bg}
                type="button"
                title={bg === 'transparent' ? '取消高亮' : `高亮 ${bg}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyCommand('hiliteColor', bg);
                }}
                style={{ backgroundColor: bg === 'transparent' ? '#FFFFFF' : bg }}
                className="w-3.5 h-3.5 rounded border border-[#CBD5E1] cursor-pointer hover:scale-110 transition-transform"
              />
            ))}
          </div>
        </div>
      </div>

      {/* Rich Text Paste & Visual Edit Box */}
      <div className="relative rounded-lg border border-[#CBD5E1] bg-white focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/15 transition-all">
        {isEmpty && (
          <div className="pointer-events-none absolute inset-x-3 top-2.5 text-xs text-[#94A3B8] leading-relaxed">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitCurrentContent}
          onBlur={emitCurrentContent}
          onPaste={handlePaste}
          className="min-h-[130px] max-h-[280px] overflow-y-auto px-3 py-2.5 text-xs text-[#0F172A] leading-relaxed focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#CBD5E1] [&_blockquote]:pl-2.5 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[#E2E8F0] [&_td]:px-1.5 [&_td]:py-1 [&_th]:border [&_th]:border-[#CBD5E1] [&_th]:bg-[#F8FAFC] [&_th]:px-1.5 [&_th]:py-1 [&_a]:text-[#2563EB] [&_a]:underline [&_img]:max-w-full [&_img]:rounded"
        />
      </div>

      {/* Paste Tip & Auto-Fit Height */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
        <span className="inline-flex items-center gap-1 min-w-0 truncate">
          <ClipboardPaste className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          <span className="truncate">支持直接粘贴保留颜色、加粗、列表、表格样式</span>
        </span>
        {onAutoFitHeight && (
          <button
            type="button"
            onClick={onAutoFitHeight}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] font-medium shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            匹配高度
          </button>
        )}
      </div>
    </div>
  );
};
