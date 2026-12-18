import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  ClipboardPaste,
  Code2,
  Columns2,
  Copy,
  FileText,
  GitBranch,
  Image as ImageIcon,
  Layers,
  Link2,
  ListOrdered,
  Minus,
  Monitor,
  MousePointerClick,
  Move,
  Network,
  PanelRight,
  Plus,
  Search,
  SlidersHorizontal,
  Smartphone,
  SquareStack,
  Star,
  Trash2,
  Type,
  Unlink,
  Upload,
  X,
} from 'lucide-react';
import {
  ActivityCanvas,
  ActivityDraft,
  AssetDefinition,
  BlockLayout,
  BlockType,
  ButtonActionType,
  CanvasKind,
  FlowEdge,
  FlowNode,
  LedgerMetricField,
  PageBlock,
  PosterOverlay,
  PosterOverlayKind,
} from '../types/engine';
import {
  CanvasFlowLink,
  collectCanvasFlowLinks,
  computeCanvasHeight,
  computeElasticOverlayHeight,
  createBlankCanvas,
  createUid,
  findBoundFlowForElement,
  getDefaultBlockDimensions,
  resolveBlockLayout,
} from '../utils/storage';
import { PageTopologyView } from './PageTopologyView';
import { FlowNodePickerModal } from './FlowNodePickerModal';
import { RichTextView } from './RichTextView';
import { RichTextEditor } from './RichTextEditor';
import {
  estimateRichTextHeight,
  extractPlainTextFromHtml,
  hasRichFormatting,
  plainTextToRichHtml,
  sanitizeRichHtml,
} from '../utils/richText';

interface PageDesignerProps {
  draft: ActivityDraft;
  activeCanvasId: string;
  selectedBlockId: string | null;
  selectedOverlayId: string | null;
  onSelectCanvas: (canvasId: string) => void;
  onSelectBlock: (blockId: string | null, overlayId?: string | null) => void;
  onUpdateDraft: (updater: (prev: ActivityDraft) => ActivityDraft) => void;
  onOpenBoundFlow: (flowId: string, nodeId: string) => void;
  onCreateNewFlowForElement: (elementId: string, canvasId: string, label: string) => void;
  onRequestInlineAsset: (onCreated: (asset: AssetDefinition) => void) => void;
  onNotify?: (type: 'success' | 'info' | 'error', text: string) => void;
}

function createDefaultBlock(type: BlockType, assets: AssetDefinition[]): PageBlock {
  const firstAsset = assets[0];
  const baseStyle = {
    paddingY: 14,
    paddingX: 16,
    borderRadius: 10,
    backgroundColor: 'transparent',
    textColor: '#0F172A',
    fontSize: 15,
    textAlign: 'left' as const,
  };

  switch (type) {
    case 'heading':
      return {
        id: createUid('blk'),
        type,
        level: 1,
        text: '活动主标题（支持点击直接编辑）',
        style: { ...baseStyle, fontSize: 22, textAlign: 'center', paddingY: 12 },
      };
    case 'paragraph':
      return {
        id: createUid('blk'),
        type,
        text: firstAsset
          ? `输入活动说明正文，当前持有 {{asset:${firstAsset.id}:available_balance}}。输入 / 可快捷插入动态元素。`
          : '输入活动说明正文，支持自上而下流式排版；可在此处插入行内动态资产值。',
        style: { ...baseStyle, fontSize: 14, textColor: '#334155', paddingY: 10 },
      };
    case 'rich_text':
      return {
        id: createUid('blk'),
        type,
        text: '在此粘贴或编辑富文本内容，支持保留字号、颜色、加粗、列表与表格样式。',
        richHtml:
          '<p><strong>活动规则说明</strong></p><p>支持直接 <span style="color:#2563EB;font-weight:600">Ctrl+V / ⌘V</span> 粘贴微信、飞书、Word 或网页内容，自动保留原有排版与样式。</p>',
        style: { ...baseStyle, fontSize: 14, textColor: '#334155', paddingY: 10, paddingX: 14 },
      };
    case 'divider':
      return {
        id: createUid('blk'),
        type,
        style: { ...baseStyle, paddingY: 8 },
      };
    case 'columns':
      return {
        id: createUid('blk'),
        type,
        leftTitle: '玩法一：邀好友助力',
        leftBody: '好友通过专属链接完成操作即可获得活动资产。',
        rightTitle: '玩法二：加权抽大奖',
        rightBody: '累计资产越多，奖池抽签权重越高。',
        style: { ...baseStyle, backgroundColor: '#F8FAFC', borderRadius: 10, paddingY: 12 },
      };
    case 'image':
      return {
        id: createUid('blk'),
        type,
        imageUrl: '',
        imageAlt: '自定义切图',
        style: { ...baseStyle, paddingY: 8, paddingX: 0, borderRadius: 10 },
      };
    case 'dynamic_metric':
      return {
        id: createUid('blk'),
        type,
        metricLabel: firstAsset ? `我的${firstAsset.name}` : '当前可用资产',
        assetId: firstAsset?.id || '',
        metricField: 'available_balance',
        style: { ...baseStyle, backgroundColor: '#F8FAFC', borderRadius: 10, textAlign: 'center' },
      };
    case 'progress_bar':
      return {
        id: createUid('blk'),
        type,
        progressTitle: firstAsset ? `${firstAsset.name}达成进度` : '活动目标进度',
        assetId: firstAsset?.id || '',
        metricField: 'total_earned',
        progressTarget: 100,
        progressColor: '#2563EB',
        style: { ...baseStyle, backgroundColor: '#F8FAFC', borderRadius: 10 },
      };
    case 'action_button':
      return {
        id: createUid('blk'),
        type,
        buttonText: '立即参与活动',
        buttonBgColor: '#2563EB',
        buttonTextColor: '#FFFFFF',
        interaction: {
          actionType: 'trigger_flow',
          triggerLabel: '点击「立即参与活动」',
        },
        style: { ...baseStyle, textAlign: 'center', borderRadius: 10, paddingY: 10 },
      };
    case 'repeater':
      return {
        id: createUid('blk'),
        type,
        repeaterSource: 'leaderboard',
        repeaterTitle: '实时排行榜',
        repeaterItemBg: '#F8FAFC',
        repeaterShowRank: true,
        repeaterScoreLabel: firstAsset?.name || '分值',
        repeaterPrimaryField: 'nickname',
        repeaterScoreAssetId: firstAsset?.id || '',
        style: { ...baseStyle, backgroundColor: '#FFFFFF', borderRadius: 10, paddingY: 12 },
      };
    case 'poster':
      return {
        id: createUid('blk'),
        type,
        imageUrl: '',
        imageAlt: '主视觉海报底图',
        posterHeight: 320,
        overlays: [],
        style: { ...baseStyle, paddingY: 8, paddingX: 0, borderRadius: 12 },
      };
  }
}

const INSERT_ITEMS: Array<{
  type: BlockType;
  label: string;
  group: 'layout' | 'dynamic';
  icon: React.ReactNode;
}> = [
  { type: 'heading', label: '标题', group: 'layout', icon: <Type className="w-3.5 h-3.5" /> },
  { type: 'paragraph', label: '正文段落', group: 'layout', icon: <FileText className="w-3.5 h-3.5" /> },
  { type: 'rich_text', label: '富文本（保留样式）', group: 'layout', icon: <ClipboardPaste className="w-3.5 h-3.5" /> },
  { type: 'columns', label: '双栏卡片', group: 'layout', icon: <Columns2 className="w-3.5 h-3.5" /> },
  { type: 'image', label: '自定义切图', group: 'layout', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  { type: 'poster', label: '自由视觉海报块', group: 'layout', icon: <Layers className="w-3.5 h-3.5" /> },
  { type: 'divider', label: '分割线', group: 'layout', icon: <Minus className="w-3.5 h-3.5" /> },
  { type: 'action_button', label: '交互触发按钮', group: 'dynamic', icon: <MousePointerClick className="w-3.5 h-3.5" /> },
  { type: 'dynamic_metric', label: '动态数值', group: 'dynamic', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
  { type: 'progress_bar', label: '资产进度条', group: 'dynamic', icon: <Star className="w-3.5 h-3.5" /> },
  { type: 'repeater', label: 'Repeater 动态列表', group: 'dynamic', icon: <ListOrdered className="w-3.5 h-3.5" /> },
];

export const PageDesigner: React.FC<PageDesignerProps> = ({
  draft,
  activeCanvasId,
  selectedBlockId,
  selectedOverlayId,
  onSelectCanvas,
  onSelectBlock,
  onUpdateDraft,
  onOpenBoundFlow,
  onCreateNewFlowForElement,
  onRequestInlineAsset,
  onNotify,
}) => {
  const [subView, setSubView] = useState<'editor' | 'topology'>('editor');
  const [viewportMode, setViewportMode] = useState<'mobile' | 'pc'>('mobile');
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [schemaModalOpen, setSchemaModalOpen] = useState(false);
  const [renamingCanvasId, setRenamingCanvasId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [rightPanelWidth, setRightPanelWidth] = useState(340);
  const [isResizingRight, setIsResizingRight] = useState(false);
  const resizeStartRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'style' | 'interaction'>('style');
  const [leftSidebarTab, setLeftSidebarTab] = useState<'layers' | 'palette'>('layers');
  const [layerSearch, setLayerSearch] = useState('');
  const blockDomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [flowPickerTarget, setFlowPickerTarget] = useState<{
    elementId: string;
    canvasId: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    if (!isResizingRight) return;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handleMove = (e: PointerEvent) => {
      if (!resizeStartRef.current) return;
      const delta = resizeStartRef.current.startX - e.clientX;
      const next = Math.min(560, Math.max(260, Math.round(resizeStartRef.current.startWidth + delta)));
      setRightPanelWidth(next);
    };

    const handleUp = () => {
      setIsResizingRight(false);
      resizeStartRef.current = null;
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isResizingRight]);

  const getBlockTypeLabel = (type: BlockType): string => {
    const map: Record<BlockType, string> = {
      heading: '标题元素',
      paragraph: '正文文本',
      rich_text: '富文本',
      divider: '分割线',
      columns: '双栏卡片',
      image: '自定义切图',
      dynamic_metric: '动态数值',
      progress_bar: '进度条',
      action_button: '交互按钮',
      repeater: '动态列表',
      poster: '视觉海报',
    };
    return map[type] || '页面元素';
  };

  const getBlockDefaultLabel = (block: PageBlock): string =>
    block.buttonText ||
    block.metricLabel ||
    block.progressTitle ||
    block.repeaterTitle ||
    (block.text ? block.text.slice(0, 14) : '') ||
    getBlockTypeLabel(block.type);

  const findUiDriversForElement = (elementId: string) => {
    const drivers: { flowId: string; flowName: string; nodeId: string; nodeTitle: string; summary: string }[] = [];
    for (const flow of draft.flows) {
      for (const node of flow.nodes) {
        if (node.subType === 'update_ui_state' && node.config.uiTargetElementId === elementId) {
          const parts: string[] = [];
          if (node.config.uiTextTemplate) parts.push(`文案「${node.config.uiTextTemplate}」`);
          if (node.config.uiVisibility && node.config.uiVisibility !== 'keep') {
            parts.push(node.config.uiVisibility === 'show' ? '显示' : '隐藏');
          }
          if (node.config.uiDisabled && node.config.uiDisabled !== 'keep') {
            parts.push(node.config.uiDisabled === 'disable' ? '禁用点击' : '恢复可点');
          }
          if (node.config.uiBgColor || node.config.uiTextColor || node.config.uiBorderColor) {
            parts.push('动态配色');
          }
          if (node.config.uiAnimation && node.config.uiAnimation !== 'none') {
            parts.push(`动效(${node.config.uiAnimation})`);
          }
          drivers.push({
            flowId: flow.id,
            flowName: flow.name,
            nodeId: node.id,
            nodeTitle: node.title,
            summary: parts.length > 0 ? parts.join(' · ') : '已绑定样式/状态变更',
          });
        }
      }
    }
    return drivers;
  };

  // Drag/resize state for freeform canvas blocks
  const artboardStageRef = useRef<HTMLDivElement>(null);
  const [centerSnapped, setCenterSnapped] = useState(false);
  const [blockDrag, setBlockDrag] = useState<{
    blockId: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    stageW: number;
    moved: boolean;
  } | null>(null);

  // Drag/resize state for poster overlays
  const posterBoxRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const overlayDomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const artboardFlowWrapperRef = useRef<HTMLDivElement>(null);
  const linkedOverlayCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [artboardConnectorLines, setArtboardConnectorLines] = useState<
    Array<{ link: CanvasFlowLink; sx: number; sy: number; tx: number; ty: number }>
  >([]);
  const [overlayDrag, setOverlayDrag] = useState<{
    blockId: string;
    overlayId: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    boxW: number;
    boxH: number;
  } | null>(null);

  const activeCanvas = useMemo(
    () => draft.canvases.find((c) => c.id === activeCanvasId) || draft.canvases[0],
    [draft.canvases, activeCanvasId]
  );

  const pages = useMemo(() => draft.canvases.filter((c) => c.kind === 'page'), [draft.canvases]);
  const overlaysList = useMemo(
    () => draft.canvases.filter((c) => c.kind !== 'page'),
    [draft.canvases]
  );

  // Discover all overlay/navigation transitions originating from the currently edited page canvas
  const allCanvasLinks = useMemo(() => collectCanvasFlowLinks(draft), [draft]);

  const activePageOverlayLinks = useMemo(() => {
    if (!activeCanvas || activeCanvas.kind !== 'page') return [];
    return allCanvasLinks.filter(
      (l) => l.sourceCanvasId === activeCanvas.id && l.kind === 'overlay'
    );
  }, [allCanvasLinks, activeCanvas]);

  const linkedOverlayEntries = useMemo(() => {
    if (!activeCanvas || activeCanvas.kind !== 'page') return [];
    // Order target overlays by vertical position of their triggering block on the main page
    const blockYMap = new Map<string, number>();
    activeCanvas.blocks.forEach((b, idx) => {
      blockYMap.set(b.id, resolveBlockLayout(b, idx).y);
    });

    const grouped = new Map<string, { canvas: ActivityCanvas; links: CanvasFlowLink[]; minY: number }>();
    for (const link of activePageOverlayLinks) {
      const targetCanvas = draft.canvases.find((c) => c.id === link.targetCanvasId);
      if (!targetCanvas) continue;
      const y = blockYMap.get(link.sourceBlockId) ?? 0;
      const existing = grouped.get(targetCanvas.id);
      if (existing) {
        existing.links.push(link);
        existing.minY = Math.min(existing.minY, y);
      } else {
        grouped.set(targetCanvas.id, { canvas: targetCanvas, links: [link], minY: y });
      }
    }
    return Array.from(grouped.values()).sort((a, b) => a.minY - b.minY);
  }, [activeCanvas, activePageOverlayLinks, draft.canvases]);

  // Measure live DOM positions for button -> associated modal/drawer SVG curves
  useLayoutEffect(() => {
    if (!activeCanvas || activeCanvas.kind !== 'page' || activePageOverlayLinks.length === 0) {
      setArtboardConnectorLines([]);
      return;
    }

    const computeLines = () => {
      const wrapper = artboardFlowWrapperRef.current;
      if (!wrapper) return;
      const wRect = wrapper.getBoundingClientRect();
      const next: Array<{ link: CanvasFlowLink; sx: number; sy: number; tx: number; ty: number }> = [];

      for (const link of activePageOverlayLinks) {
        const srcEl = link.sourceOverlayId
          ? overlayDomRefs.current[link.sourceOverlayId] || blockDomRefs.current[link.sourceBlockId]
          : blockDomRefs.current[link.sourceBlockId];
        const tgtEl = linkedOverlayCardRefs.current[link.targetCanvasId];
        if (!srcEl || !tgtEl) continue;

        const sRect = srcEl.getBoundingClientRect();
        const tRect = tgtEl.getBoundingClientRect();
        next.push({
          link,
          sx: Math.round(sRect.right - wRect.left),
          sy: Math.round(sRect.top + sRect.height / 2 - wRect.top),
          tx: Math.round(tRect.left - wRect.left),
          ty: Math.round(tRect.top + Math.min(56, tRect.height / 2) - wRect.top),
        });
      }
      setArtboardConnectorLines(next);
    };

    const raf = window.requestAnimationFrame(computeLines);
    const wrapper = artboardFlowWrapperRef.current;
    let ro: ResizeObserver | null = null;
    if (wrapper && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => computeLines());
      ro.observe(wrapper);
    }
    window.addEventListener('resize', computeLines);
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', computeLines);
    };
  }, [
    activeCanvas,
    activePageOverlayLinks,
    viewportMode,
    rightPanelWidth,
    selectedBlockId,
    selectedOverlayId,
    blockDrag,
    overlayDrag,
  ]);

  const selectedBlock = useMemo(
    () => activeCanvas?.blocks.find((b) => b.id === selectedBlockId) || null,
    [activeCanvas, selectedBlockId]
  );

  const selectedOverlay = useMemo(() => {
    if (!selectedBlock || selectedBlock.type !== 'poster' || !selectedOverlayId) return null;
    return selectedBlock.overlays?.find((ov) => ov.id === selectedOverlayId) || null;
  }, [selectedBlock, selectedOverlayId]);

  const maxCanvasZ = useMemo(() => {
    if (!activeCanvas || activeCanvas.blocks.length === 0) return 10;
    return activeCanvas.blocks.reduce(
      (max, b, i) => Math.max(max, resolveBlockLayout(b, i).zIndex),
      10
    );
  }, [activeCanvas]);

  const sortedCanvasLayers = useMemo(() => {
    if (!activeCanvas) return [];
    const q = layerSearch.trim().toLowerCase();
    return activeCanvas.blocks
      .map((block, index) => ({
        block,
        index,
        layout: resolveBlockLayout(block, index),
      }))
      .filter(({ block }) => {
        if (!q) return true;
        const name = getBlockDefaultLabel(block).toLowerCase();
        const typeLbl = getBlockTypeLabel(block.type).toLowerCase();
        const ovMatch = (block.overlays || []).some((ov) =>
          (ov.label || '').toLowerCase().includes(q)
        );
        return name.includes(q) || typeLbl.includes(q) || block.id.toLowerCase().includes(q) || ovMatch;
      })
      .sort((a, b) => b.layout.zIndex - a.layout.zIndex || b.index - a.index);
  }, [activeCanvas, layerSearch]);

  const getBlockIcon = (type: BlockType) => {
    switch (type) {
      case 'heading':
      case 'paragraph':
        return <Type className="w-3.5 h-3.5 shrink-0" />;
      case 'rich_text':
        return <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />;
      case 'divider':
        return <Minus className="w-3.5 h-3.5 shrink-0" />;
      case 'columns':
        return <Columns2 className="w-3.5 h-3.5 shrink-0" />;
      case 'image':
        return <ImageIcon className="w-3.5 h-3.5 shrink-0" />;
      case 'poster':
        return <Layers className="w-3.5 h-3.5 shrink-0" />;
      case 'dynamic_metric':
      case 'progress_bar':
        return <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />;
      case 'action_button':
        return <MousePointerClick className="w-3.5 h-3.5 shrink-0" />;
      case 'repeater':
        return <ListOrdered className="w-3.5 h-3.5 shrink-0" />;
      default:
        return <SquareStack className="w-3.5 h-3.5 shrink-0" />;
    }
  };

  const handleLocateElement = (blockId: string, overlayId?: string | null) => {
    onSelectBlock(blockId, overlayId || null);
    window.requestAnimationFrame(() => {
      blockDomRefs.current[blockId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'nearest',
      });
    });
  };

  const handleBringToFront = (blockId: string, index: number) => {
    if (!activeCanvas) return;
    const topZ = activeCanvas.blocks.reduce(
      (max, b, i) => Math.max(max, resolveBlockLayout(b, i).zIndex),
      0
    );
    updateBlock(blockId, (b) => {
      const cur = resolveBlockLayout(b, index);
      return {
        ...b,
        layout: { ...cur, zIndex: cur.zIndex === topZ ? topZ : topZ + 1 },
      };
    });
  };

  const updateCanvas = (canvasId: string, updater: (c: ActivityCanvas) => ActivityCanvas) => {
    onUpdateDraft((prev) => ({
      ...prev,
      canvases: prev.canvases.map((c) => (c.id === canvasId ? updater(c) : c)),
    }));
  };

  const updateBlock = (blockId: string, updater: (b: PageBlock) => PageBlock) => {
    if (!activeCanvas) return;
    updateCanvas(activeCanvas.id, (c) => ({
      ...c,
      blocks: c.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
    }));
  };

  const handleAddCanvas = (kind: CanvasKind) => {
    const count = draft.canvases.filter((c) => c.kind === kind).length + 1;
    const baseName =
      kind === 'page' ? `子页面 ${count}` : kind === 'modal' ? `弹窗 ${count}` : `抽屉 ${count}`;
    const newCanvas = createBlankCanvas(baseName, kind, false, draft.canvases.length);
    onUpdateDraft((prev) => ({
      ...prev,
      canvases: [...prev.canvases, newCanvas],
    }));
    onSelectCanvas(newCanvas.id);
    onSelectBlock(null, null);
  };

  const handleDuplicateCanvas = (canvas: ActivityCanvas) => {
    const cloned: ActivityCanvas = JSON.parse(JSON.stringify(canvas));
    cloned.id = createUid(canvas.kind);
    cloned.name = `${canvas.name} 副本`;
    cloned.isDefault = false;
    cloned.topologyPos = {
      x: canvas.topologyPos.x + 40,
      y: canvas.topologyPos.y + 40,
    };
    cloned.blocks = cloned.blocks.map((b) => ({
      ...b,
      id: createUid('blk'),
      overlays: b.overlays?.map((ov) => ({ ...ov, id: createUid('ov') })),
    }));
    onUpdateDraft((prev) => ({
      ...prev,
      canvases: [...prev.canvases, cloned],
    }));
    onSelectCanvas(cloned.id);
  };

  const handleDeleteCanvas = (canvas: ActivityCanvas) => {
    if (canvas.kind === 'page' && pages.length <= 1) return;
    onUpdateDraft((prev) => {
      const remaining = prev.canvases.filter((c) => c.id !== canvas.id);
      if (canvas.isDefault) {
        const firstPage = remaining.find((c) => c.kind === 'page');
        if (firstPage) firstPage.isDefault = true;
      }
      return { ...prev, canvases: remaining };
    });
    if (activeCanvas?.id === canvas.id) {
      const fallback = draft.canvases.find((c) => c.id !== canvas.id);
      if (fallback) onSelectCanvas(fallback.id);
      onSelectBlock(null, null);
    }
  };

  const handleSetDefaultPage = (canvasId: string) => {
    onUpdateDraft((prev) => ({
      ...prev,
      canvases: prev.canvases.map((c) =>
        c.kind === 'page' ? { ...c, isDefault: c.id === canvasId } : c
      ),
    }));
  };

  const handleInsertBlock = (type: BlockType) => {
    if (!activeCanvas) return;
    const block = createDefaultBlock(type, draft.assets);
    const dims = getDefaultBlockDimensions(type);
    const existingLayouts = activeCanvas.blocks.map((b, i) => resolveBlockLayout(b, i));
    const maxZ = existingLayouts.reduce((m, l) => Math.max(m, l.zIndex), 0);
    const nextY =
      existingLayouts.length === 0
        ? 28
        : Math.min(480, Math.max(...existingLayouts.map((l) => l.y + 44)));
    const nextX = Math.max(
      2,
      Math.min(100 - dims.w, Math.round(((100 - dims.w) / 2 + ((existingLayouts.length % 3) - 1) * 4) * 10) / 10)
    );
    block.layout = {
      x: nextX,
      y: nextY,
      w: dims.w,
      h: dims.h,
      zIndex: maxZ + 1,
    };

    updateCanvas(activeCanvas.id, (c) => ({
      ...c,
      blocks: [...c.blocks, block],
    }));
    onSelectBlock(block.id, null);
    setSlashMenuOpen(false);
  };

  const syncRichTextBlockHeight = (blockId: string) => {
    window.requestAnimationFrame(() => {
      const domEl = blockDomRefs.current[blockId];
      if (!domEl) return;
      const measured = Math.max(64, Math.ceil(domEl.scrollHeight) + 6);
      updateBlock(blockId, (b) => {
        const curIdx = activeCanvas?.blocks.findIndex((item) => item.id === blockId) ?? 0;
        const cur = resolveBlockLayout(b, Math.max(0, curIdx));
        if (Math.abs(cur.h - measured) < 4) return b;
        return {
          ...b,
          layout: {
            ...cur,
            h: measured,
          },
        };
      });
    });
  };

  // Direct Ctrl+V / Cmd+V rich-text paste onto any active Page, Modal, or Drawer canvas
  useEffect(() => {
    if (subView !== 'editor' || !activeCanvas) return;

    const handleGlobalCanvasPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest('[contenteditable="true"]'))
        ) {
          return;
        }
      }

      const clipboard = e.clipboardData;
      if (!clipboard) return;

      const rawHtml = clipboard.getData('text/html');
      const rawPlain = clipboard.getData('text/plain');
      const safeHtml =
        rawHtml && rawHtml.trim()
          ? sanitizeRichHtml(rawHtml)
          : plainTextToRichHtml(rawPlain || '');

      if (!safeHtml) return;

      e.preventDefault();

      const plainText = extractPlainTextFromHtml(safeHtml) || (rawPlain || '').trim();
      const baseWidthPx =
        activeCanvas.kind === 'modal'
          ? 360
          : activeCanvas.kind === 'drawer' || viewportMode === 'mobile'
          ? 375
          : activeCanvas.desktopLayout === 'full'
          ? 960
          : 720;
      const blockWidthPct = activeCanvas.kind === 'page' && viewportMode === 'pc' ? 86 : 92;
      const estHeight = estimateRichTextHeight(safeHtml, (baseWidthPx * blockWidthPct) / 100);

      const existingLayouts = activeCanvas.blocks.map((b, i) => resolveBlockLayout(b, i));
      const maxZ = existingLayouts.reduce((m, l) => Math.max(m, l.zIndex), 0);
      const nextY =
        existingLayouts.length === 0
          ? 16
          : Math.max(...existingLayouts.map((l) => l.y + l.h)) + 16;
      const nextX = Math.round(((100 - blockWidthPct) / 2) * 10) / 10;

      const newBlock: PageBlock = {
        id: createUid('blk'),
        type: 'rich_text',
        text: plainText,
        richHtml: safeHtml,
        style: {
          paddingY: 10,
          paddingX: 12,
          borderRadius: 10,
          backgroundColor: 'transparent',
          textColor: '#0F172A',
          fontSize: 14,
          textAlign: 'left',
        },
        layout: {
          x: nextX,
          y: nextY,
          w: blockWidthPct,
          h: estHeight,
          zIndex: maxZ + 1,
        },
      };

      updateCanvas(activeCanvas.id, (c) => ({
        ...c,
        blocks: [...c.blocks, newBlock],
      }));
      onSelectBlock(newBlock.id, null);
      setInspectorTab('style');
      onNotify?.(
        'success',
        `已在${activeCanvas.kind === 'modal' ? '弹窗' : activeCanvas.kind === 'drawer' ? '抽屉' : '页面'}中直接粘贴富文本并保留样式`
      );
      window.setTimeout(() => {
        syncRichTextBlockHeight(newBlock.id);
      }, 60);
    };

    window.addEventListener('paste', handleGlobalCanvasPaste);
    return () => {
      window.removeEventListener('paste', handleGlobalCanvasPaste);
    };
  }, [subView, activeCanvas, viewportMode]);

  const handleDuplicateBlock = (block: PageBlock, index: number) => {
    if (!activeCanvas) return;
    const layout = resolveBlockLayout(block, index);
    const maxZ = activeCanvas.blocks.reduce(
      (m, b, i) => Math.max(m, resolveBlockLayout(b, i).zIndex),
      0
    );
    const cloned: PageBlock = JSON.parse(JSON.stringify(block));
    cloned.id = createUid('blk');
    cloned.layout = {
      ...layout,
      x: Math.min(100 - layout.w, Math.round((layout.x + 4) * 10) / 10),
      y: layout.y + 24,
      zIndex: maxZ + 1,
    };
    cloned.overlays = cloned.overlays?.map((ov) => ({ ...ov, id: createUid('ov') }));
    updateCanvas(activeCanvas.id, (c) => ({
      ...c,
      blocks: [...c.blocks, cloned],
    }));
    onSelectBlock(cloned.id, null);
  };

  const handleAdjustZIndex = (blockId: string, index: number, delta: number) => {
    updateBlock(blockId, (b) => {
      const cur = resolveBlockLayout(b, index);
      return {
        ...b,
        layout: { ...cur, zIndex: Math.max(1, cur.zIndex + delta) },
      };
    });
  };

  const handleBlockPointerDown = (
    e: React.PointerEvent,
    block: PageBlock,
    index: number,
    mode: 'move' | 'resize',
    forceDrag = false
  ) => {
    const targetEl = e.target as HTMLElement;
    // Allow direct typing inside input/textarea when block is already selected (unless dragged via drag handle)
    if (
      !forceDrag &&
      mode === 'move' &&
      selectedBlockId === block.id &&
      (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA')
    ) {
      e.stopPropagation();
      return;
    }
    if (targetEl.closest('[data-block-action="true"]')) return;

    e.stopPropagation();
    const stage = artboardStageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const layout = resolveBlockLayout(block, index);
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelectBlock(block.id, null);
    setBlockDrag({
      blockId: block.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: layout.x,
      origY: layout.y,
      origW: layout.w,
      origH: layout.h,
      stageW: rect.width,
      moved: false,
    });
  };

  const handleBlockPointerMove = (e: React.PointerEvent) => {
    if (!blockDrag) return;
    const dxPx = e.clientX - blockDrag.startX;
    const dyPx = e.clientY - blockDrag.startY;
    if (!blockDrag.moved && Math.abs(dxPx) < 3 && Math.abs(dyPx) < 3) return;
    blockDrag.moved = true;

    const dxPct = (dxPx / blockDrag.stageW) * 100;

    updateBlock(blockDrag.blockId, (b) => {
      const cur: BlockLayout = b.layout || {
        x: blockDrag.origX,
        y: blockDrag.origY,
        w: blockDrag.origW,
        h: blockDrag.origH,
        zIndex: 1,
      };
      if (blockDrag.mode === 'move') {
        let nextX = Math.max(
          0,
          Math.min(100 - cur.w, Math.round((blockDrag.origX + dxPct) * 10) / 10)
        );
        const centerPct = nextX + cur.w / 2;
        if (Math.abs(centerPct - 50) <= 1.2) {
          nextX = Math.round(((100 - cur.w) / 2) * 10) / 10;
          setCenterSnapped(true);
        } else {
          setCenterSnapped(false);
        }
        const nextY = Math.max(0, Math.round(blockDrag.origY + dyPx));
        return { ...b, layout: { ...cur, x: nextX, y: nextY } };
      }

      const nextW = Math.max(
        14,
        Math.min(100 - cur.x, Math.round((blockDrag.origW + dxPct) * 10) / 10)
      );
      const nextH = Math.max(28, Math.round(blockDrag.origH + dyPx));
      return {
        ...b,
        posterHeight: b.type === 'poster' ? nextH : b.posterHeight,
        layout: { ...cur, w: nextW, h: nextH },
      };
    });
  };

  const handleBlockPointerUp = () => {
    setBlockDrag(null);
    setCenterSnapped(false);
  };

  const handleDeleteBlock = (blockId: string) => {
    if (!activeCanvas) return;
    const targetBlock = activeCanvas.blocks.find((b) => b.id === blockId);
    const affectedIds = [blockId, ...(targetBlock?.overlays?.map((o) => o.id) || [])];
    const hadBoundFlow = affectedIds.some((id) => Boolean(findBoundFlowForElement(draft, id)));

    // Strictly delete ONLY the UI element — never remove or mutate existing flows
    updateCanvas(activeCanvas.id, (c) => ({
      ...c,
      blocks: c.blocks.filter((b) => b.id !== blockId),
    }));
    if (selectedBlockId === blockId) onSelectBlock(null, null);
    if (hadBoundFlow) {
      onNotify?.('info', '已删除 UI 元素，关联的已有流程已完整保留，可随时重新绑定至其他元素');
    }
  };

  const handleBindElementToFlowNode = (
    target: { elementId: string; canvasId: string; label: string },
    flowId: string,
    nodeId: string,
    openFlowAfter: boolean
  ) => {
    const targetFlow = draft.flows.find((f) => f.id === flowId);
    const targetNode = targetFlow?.nodes.find((n) => n.id === nodeId);
    if (!targetFlow || !targetNode) return;

    let finalTriggerNodeId = targetNode.id;

    if (targetNode.category === 'trigger' && targetNode.subType === 'page_click') {
      onUpdateDraft((prev) => ({
        ...prev,
        flows: prev.flows.map((f) => ({
          ...f,
          nodes: f.nodes.map((n) => {
            if (f.id === flowId && n.id === nodeId) {
              return {
                ...n,
                config: {
                  ...n.config,
                  triggerElementId: target.elementId,
                  triggerCanvasId: target.canvasId,
                },
              };
            }
            if (
              n.category === 'trigger' &&
              n.subType === 'page_click' &&
              n.config.triggerElementId === target.elementId
            ) {
              return {
                ...n,
                config: {
                  ...n.config,
                  triggerElementId: undefined,
                  triggerCanvasId: undefined,
                },
              };
            }
            return n;
          }),
        })),
      }));
    } else {
      const newTriggerId = createUid('node');
      finalTriggerNodeId = newTriggerId;
      const newTrigger: FlowNode = {
        id: newTriggerId,
        category: 'trigger',
        subType: 'page_click',
        title: target.label || '页面点击入口',
        x: Math.max(24, targetNode.x - 270),
        y: targetNode.category === 'trigger' ? targetNode.y + 116 : targetNode.y,
        config: {
          triggerElementId: target.elementId,
          triggerCanvasId: target.canvasId,
        },
      };

      const newEdges: FlowEdge[] =
        targetNode.category === 'trigger'
          ? targetFlow.edges
              .filter((e) => e.source === targetNode.id)
              .map((e) => ({
                id: createUid('edge'),
                source: newTriggerId,
                target: e.target,
                branch: 'default' as const,
              }))
          : [
              {
                id: createUid('edge'),
                source: newTriggerId,
                target: targetNode.id,
                branch: 'default',
              },
            ];

      onUpdateDraft((prev) => ({
        ...prev,
        flows: prev.flows.map((f) => {
          const clearedNodes = f.nodes.map((n) =>
            n.category === 'trigger' &&
            n.subType === 'page_click' &&
            n.config.triggerElementId === target.elementId
              ? {
                  ...n,
                  config: {
                    ...n.config,
                    triggerElementId: undefined,
                    triggerCanvasId: undefined,
                  },
                }
              : n
          );
          if (f.id !== flowId) return { ...f, nodes: clearedNodes };
          return {
            ...f,
            nodes: [...clearedNodes, newTrigger],
            edges: [...f.edges, ...newEdges],
          };
        }),
      }));
    }

    setFlowPickerTarget(null);
    onNotify?.('success', `已绑定至流程「${targetFlow.name}」· 节点「${targetNode.title}」`);
    if (openFlowAfter) {
      onOpenBoundFlow(flowId, finalTriggerNodeId);
    }
  };

  const handleUnbindElementFromFlow = (elementId: string) => {
    // Only clear binding pointer — never delete existing flows or nodes
    onUpdateDraft((prev) => ({
      ...prev,
      flows: prev.flows.map((f) => ({
        ...f,
        nodes: f.nodes.map((n) =>
          n.category === 'trigger' &&
          n.subType === 'page_click' &&
          n.config.triggerElementId === elementId
            ? {
                ...n,
                config: {
                  ...n.config,
                  triggerElementId: undefined,
                  triggerCanvasId: undefined,
                },
              }
            : n
        ),
      })),
    }));
    onNotify?.('info', '已解除点击绑定，原有流程与节点已完整保留');
  };

  // Find a downstream open_overlay / navigate_page node reachable from a flow trigger
  const findReachableTransitionNode = (
    flow: ActivityDraft['flows'][number],
    triggerNodeId: string,
    subType: 'open_overlay' | 'navigate_page'
  ): FlowNode | null => {
    const visited = new Set<string>([triggerNodeId]);
    const queue = [triggerNodeId];
    while (queue.length > 0) {
      const curId = queue.shift()!;
      const outEdges = flow.edges.filter((e) => e.source === curId);
      for (const edge of outEdges) {
        const next = flow.nodes.find((n) => n.id === edge.target);
        if (!next) continue;
        if (next.subType === subType) return next;
        if (!visited.has(next.id)) {
          visited.add(next.id);
          queue.push(next.id);
        }
      }
    }
    return null;
  };

  // Find the last node along the primary/success execution path starting from triggerNodeId
  const findMainPathTailNode = (
    flow: ActivityDraft['flows'][number],
    triggerNodeId: string
  ): FlowNode | null => {
    const trigger = flow.nodes.find((n) => n.id === triggerNodeId);
    if (!trigger) return null;
    let cur = trigger;
    const visited = new Set<string>([cur.id]);
    while (true) {
      const nextEdge =
        flow.edges.find(
          (e) => e.source === cur.id && (e.branch === 'true' || e.branch === 'default')
        ) || flow.edges.find((e) => e.source === cur.id);
      if (!nextEdge) return cur;
      const nextNode = flow.nodes.find((n) => n.id === nextEdge.target);
      if (!nextNode || visited.has(nextNode.id)) return cur;
      visited.add(nextNode.id);
      cur = nextNode;
    }
  };

  // Immediately synchronize a button/hotspot's modal/drawer or page navigation choice into its bound flow
  const handleSyncElementFlowTransition = (
    elementId: string,
    label: string,
    actionSubType: 'open_overlay' | 'navigate_page',
    requestedTargetCanvasId: string,
    owner: { kind: 'block'; blockId: string } | { kind: 'overlay'; blockId: string; overlayId: string }
  ) => {
    if (!activeCanvas) return;

    const existingBound = findBoundFlowForElement(draft, elementId);
    const cleanLabel = label.replace(/^点击「|」$/g, '') || '按钮';

    // Clearing the dropdown removes the corresponding open_overlay / navigate_page node from the bound flow
    if (!requestedTargetCanvasId) {
      if (!existingBound) return;
      const boundFlow = draft.flows.find((f) => f.id === existingBound.flowId);
      if (!boundFlow) return;
      const existingActionNode = findReachableTransitionNode(
        boundFlow,
        existingBound.node.id,
        actionSubType
      );
      if (!existingActionNode) return;

      onUpdateDraft((prev) => ({
        ...prev,
        flows: prev.flows.map((f) =>
          f.id !== existingBound.flowId
            ? f
            : {
                ...f,
                nodes: f.nodes.filter((n) => n.id !== existingActionNode.id),
                edges: f.edges.filter(
                  (e) => e.source !== existingActionNode.id && e.target !== existingActionNode.id
                ),
              }
        ),
      }));
      onNotify?.(
        'info',
        `已从流程「${existingBound.flowName}」中移除「${existingActionNode.title}」节点`
      );
      return;
    }

    let createdOverlayCanvas: ActivityCanvas | null = null;
    let finalTargetId = requestedTargetCanvasId;

    if (actionSubType === 'open_overlay' && requestedTargetCanvasId === '__create_modal__') {
      const count = draft.canvases.filter((c) => c.kind === 'modal').length + 1;
      const newModal = createBlankCanvas(`弹窗 ${count}`, 'modal', false, draft.canvases.length);
      const headingBlock = createDefaultBlock('heading', draft.assets);
      headingBlock.text = `${cleanLabel.slice(0, 10)}弹窗`;
      headingBlock.layout = { x: 8, y: 20, w: 84, h: 48, zIndex: 1 };
      const bodyBlock = createDefaultBlock('paragraph', draft.assets);
      bodyBlock.text = '在此编辑弹窗展示内容，可关联活动资产与后续交互按钮。';
      bodyBlock.layout = { x: 8, y: 80, w: 84, h: 72, zIndex: 2 };
      newModal.blocks = [headingBlock, bodyBlock];
      createdOverlayCanvas = newModal;
      finalTargetId = newModal.id;
    }

    const targetCanvas =
      createdOverlayCanvas || draft.canvases.find((c) => c.id === finalTargetId);
    if (!targetCanvas) return;

    const actionTitle =
      actionSubType === 'open_overlay'
        ? `唤起「${targetCanvas.name}」`
        : `跳转「${targetCanvas.name}」`;

    // Precompute user-facing notification synchronously before React state updater runs
    let notifyMsg = '';
    if (existingBound) {
      const boundFlowNow = draft.flows.find((f) => f.id === existingBound.flowId);
      const existingActionNow = boundFlowNow
        ? findReachableTransitionNode(boundFlowNow, existingBound.node.id, actionSubType)
        : null;
      notifyMsg = existingActionNow
        ? `已同步更新流程「${existingBound.flowName}」中的节点为「${actionTitle}」`
        : `已在绑定流程「${existingBound.flowName}」中自动添加并连接「${actionTitle}」节点`;
    } else {
      const emptyFlowNow = draft.flows.find((f) => f.nodes.length === 0);
      notifyMsg = emptyFlowNow
        ? `已自动在流程「${emptyFlowNow.name}」中绑定并连接「${actionTitle}」节点`
        : `已自动创建流程「${cleanLabel} → ${targetCanvas.name}」并完成节点连线`;
    }

    onUpdateDraft((prev) => {
      // 1. Always normalize this UI element's interaction to trigger_flow (no direct conflict)
      const updatedCanvases = prev.canvases.map((c) => {
        if (c.id !== activeCanvas.id) return c;
        return {
          ...c,
          blocks: c.blocks.map((b) => {
            if (owner.kind === 'block' && b.id === owner.blockId) {
              return {
                ...b,
                interaction: {
                  actionType: 'trigger_flow' as const,
                  triggerLabel: b.interaction?.triggerLabel || `点击「${cleanLabel}」`,
                },
              };
            }
            if (owner.kind === 'overlay' && b.id === owner.blockId) {
              return {
                ...b,
                overlays: (b.overlays || []).map((ov) =>
                  ov.id === owner.overlayId
                    ? {
                        ...ov,
                        interaction: {
                          actionType: 'trigger_flow' as const,
                          triggerLabel: ov.interaction.triggerLabel || `点击「${cleanLabel}」`,
                        },
                      }
                    : ov
                ),
              };
            }
            return b;
          }),
        };
      });

      const finalCanvases = createdOverlayCanvas
        ? [...updatedCanvases, createdOverlayCanvas]
        : updatedCanvases;

      // 2. If element is ALREADY bound to a flow -> update or append node inside THAT flow!
      const liveBound = findBoundFlowForElement(prev, elementId);
      if (liveBound) {
        const targetFlow = prev.flows.find((f) => f.id === liveBound.flowId);
        if (targetFlow) {
          const existingActionNode = findReachableTransitionNode(
            targetFlow,
            liveBound.node.id,
            actionSubType
          );

          if (existingActionNode) {
            return {
              ...prev,
              canvases: finalCanvases,
              flows: prev.flows.map((f) =>
                f.id !== targetFlow.id
                  ? f
                  : {
                      ...f,
                      nodes: f.nodes.map((n) =>
                        n.id === existingActionNode.id
                          ? {
                              ...n,
                              title: actionTitle,
                              config: { ...n.config, targetCanvasId: targetCanvas.id },
                            }
                          : n
                      ),
                    }
              ),
            };
          }

          // Append new open_overlay / navigate_page node onto the main path tail of the bound flow
          const tailNode = findMainPathTailNode(targetFlow, liveBound.node.id) || liveBound.node;
          const newActionId = createUid('node');
          const newActionNode: FlowNode = {
            id: newActionId,
            category: 'action',
            subType: actionSubType,
            title: actionTitle,
            x: tailNode.x + 296,
            y: tailNode.y,
            config: {
              targetCanvasId: targetCanvas.id,
            },
          };
          const newEdge: FlowEdge = {
            id: createUid('edge'),
            source: tailNode.id,
            target: newActionId,
            branch: tailNode.category === 'trigger' ? 'default' : 'true',
          };

          return {
            ...prev,
            canvases: finalCanvases,
            flows: prev.flows.map((f) =>
              f.id !== targetFlow.id
                ? f
                : {
                    ...f,
                    nodes: [...f.nodes, newActionNode],
                    edges: [...f.edges, newEdge],
                  }
            ),
          };
        }
      }

      // 3. Element is NOT bound to any flow yet -> reuse an empty flow if available, else create a new bound flow
      const triggerNodeId = createUid('node');
      const actionNodeId = createUid('node');
      const triggerNode: FlowNode = {
        id: triggerNodeId,
        category: 'trigger',
        subType: 'page_click',
        title: `点击「${cleanLabel}」`,
        x: 64,
        y: 120,
        config: {
          triggerElementId: elementId,
          triggerCanvasId: activeCanvas.id,
        },
      };
      const actionNode: FlowNode = {
        id: actionNodeId,
        category: 'action',
        subType: actionSubType,
        title: actionTitle,
        x: 368,
        y: 120,
        config: {
          targetCanvasId: targetCanvas.id,
        },
      };
      const edge: FlowEdge = {
        id: createUid('edge'),
        source: triggerNodeId,
        target: actionNodeId,
        branch: 'default',
      };

      const emptyFlow = prev.flows.find((f) => f.nodes.length === 0);
      if (emptyFlow) {
        return {
          ...prev,
          canvases: finalCanvases,
          flows: prev.flows.map((f) =>
            f.id === emptyFlow.id
              ? {
                  ...f,
                  nodes: [triggerNode, actionNode],
                  edges: [edge],
                }
              : f
          ),
        };
      }

      const newFlowName = `${cleanLabel} → ${targetCanvas.name}`;
      return {
        ...prev,
        canvases: finalCanvases,
        flows: [
          ...prev.flows,
          {
            id: createUid('flow'),
            name: newFlowName,
            nodes: [triggerNode, actionNode],
            edges: [edge],
          },
        ],
      };
    });

    if (notifyMsg) {
      onNotify?.('success', notifyMsg);
    }
  };

  const renderFlowBindingCard = (
    elementId: string,
    label: string,
    owner: { kind: 'block'; blockId: string } | { kind: 'overlay'; blockId: string; overlayId: string }
  ) => {
    const bound = findBoundFlowForElement(draft, elementId);
    const boundFlow = bound ? draft.flows.find((f) => f.id === bound.flowId) || null : null;
    const linkedOverlayNode =
      bound && boundFlow
        ? findReachableTransitionNode(boundFlow, bound.node.id, 'open_overlay')
        : null;
    const linkedNavNode =
      bound && boundFlow
        ? findReachableTransitionNode(boundFlow, bound.node.id, 'navigate_page')
        : null;
    const hasExistingNodes = draft.flows.some((f) => f.nodes.length > 0);

    return (
      <div className="space-y-3">
        <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5">
          {bound ? (
            <>
              <div className="space-y-0.5">
                <div className="text-[11px] font-medium text-[#0F172A]">
                  已绑定流程「{bound.flowName}」
                </div>
                <div className="text-[11px] text-[#64748B]">
                  入口节点：{bound.node.title}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setFlowPickerTarget({
                      elementId,
                      canvasId: activeCanvas.id,
                      label,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2563EB] bg-white hover:bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  更换节点
                </button>
                <button
                  type="button"
                  onClick={() => onOpenBoundFlow(bound.flowId, bound.node.id)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  进入编排
                </button>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-[#E2E8F0]/70">
                <button
                  type="button"
                  onClick={() => onCreateNewFlowForElement(elementId, activeCanvas.id, label)}
                  className="text-[11px] text-[#2563EB] hover:underline cursor-pointer"
                >
                  + 改绑至新建流程
                </button>
                <button
                  type="button"
                  onClick={() => handleUnbindElementFromFlow(elementId)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                >
                  <Unlink className="w-3 h-3" />
                  解除绑定
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-[11px] text-[#475569] leading-relaxed">
                {hasExistingNodes
                  ? '尚未绑定流程节点。可直接点选已有流程节点，或在下方选择弹窗/跳转页面自动生成并关联流程。'
                  : '尚未绑定流程。可在下方直接选择唤起弹窗或跳转页面，系统将自动创建并连线至流程编排。'}
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setFlowPickerTarget({
                      elementId,
                      canvasId: activeCanvas.id,
                      label,
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  可视化选择流程节点
                </button>
                <button
                  type="button"
                  onClick={() => onCreateNewFlowForElement(elementId, activeCanvas.id, label)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-white hover:bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  不选择，直接添加新流程
                </button>
              </div>
            </>
          )}
        </div>

        {/* Live Bidirectional Flow-Synced Overlay & Page Navigation Selectors */}
        <div className="p-3 bg-white border border-[#E2E8F0] rounded-lg space-y-3">
          <div>
            <div className="text-[11px] font-semibold text-[#0F172A]">
              弹窗唤起与页面跳转（实时同步至流程）
            </div>
            <p className="text-[10px] text-[#64748B] mt-0.5 leading-relaxed">
              选择后立即自动在绑定流程中添加/更新对应节点，无需重复配置。
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] text-[#475569]">唤起弹窗 / 抽屉</label>
              {bound && linkedOverlayNode && (
                <button
                  type="button"
                  onClick={() => onOpenBoundFlow(bound.flowId, linkedOverlayNode.id)}
                  className="text-[10px] text-[#2563EB] hover:underline cursor-pointer"
                >
                  在流程中查看节点
                </button>
              )}
            </div>
            <select
              value={linkedOverlayNode?.config.targetCanvasId || ''}
              onChange={(e) =>
                handleSyncElementFlowTransition(
                  elementId,
                  label,
                  'open_overlay',
                  e.target.value,
                  owner
                )
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
            >
              <option value="">不唤起弹窗 / 抽屉</option>
              {overlaysList.map((ov) => (
                <option key={ov.id} value={ov.id}>
                  {ov.name}（{ov.kind === 'modal' ? '弹窗' : '抽屉'}）
                </option>
              ))}
              <option value="__create_modal__">+ 新建独立弹窗并自动接入流程</option>
            </select>
            {bound && linkedOverlayNode && (
              <div className="flex items-center justify-between gap-2 px-2 py-1 bg-[#F0FDFA] border border-[#CCFBF1] rounded text-[10px] text-[#0F766E]">
                <span className="truncate">
                  已同步流程「{bound.flowName}」→ {linkedOverlayNode.title}
                </span>
                {linkedOverlayNode.config.targetCanvasId && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCanvas(linkedOverlayNode.config.targetCanvasId!);
                      onSelectBlock(null, null);
                    }}
                    className="text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                  >
                    编辑弹窗
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[#F1F5F9]">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] text-[#475569]">跳转目标页面</label>
              {bound && linkedNavNode && (
                <button
                  type="button"
                  onClick={() => onOpenBoundFlow(bound.flowId, linkedNavNode.id)}
                  className="text-[10px] text-[#2563EB] hover:underline cursor-pointer"
                >
                  在流程中查看节点
                </button>
              )}
            </div>
            <select
              value={linkedNavNode?.config.targetCanvasId || ''}
              onChange={(e) =>
                handleSyncElementFlowTransition(
                  elementId,
                  label,
                  'navigate_page',
                  e.target.value,
                  owner
                )
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
            >
              <option value="">不跳转页面</option>
              {pages
                .filter((p) => p.id !== activeCanvas?.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            {bound && linkedNavNode && (
              <div className="px-2 py-1 bg-[#EFF6FF] border border-[#BFDBFE] rounded text-[10px] text-[#1D4ED8] truncate">
                已同步流程「{bound.flowName}」→ {linkedNavNode.title}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const handleAddPosterOverlay = (blockId: string, kind: PosterOverlayKind) => {
    const firstAsset = draft.assets[0];
    const overlay: PosterOverlay = {
      id: createUid('ov'),
      kind,
      label:
        kind === 'hotspot'
          ? '透明点击热区'
          : kind === 'image_button'
          ? '异形按钮'
          : firstAsset
          ? `${firstAsset.name}浮层`
          : '悬浮数值',
      x: 20,
      y: 62,
      w: kind === 'live_badge' ? 40 : 60,
      h: kind === 'live_badge' ? 14 : 18,
      zIndex: 10,
      backgroundColor:
        kind === 'hotspot'
          ? 'rgba(37,99,235,0.14)'
          : kind === 'image_button'
          ? '#2563EB'
          : 'rgba(15,23,42,0.78)',
      textColor: '#FFFFFF',
      borderRadius: 8,
      assetId: kind === 'live_badge' ? firstAsset?.id || '' : undefined,
      metricField: 'available_balance',
      prefixText: firstAsset ? `${firstAsset.name} ` : '余额 ',
      suffixText: firstAsset?.unit || '',
      interaction:
        kind === 'live_badge'
          ? { actionType: 'none' }
          : { actionType: 'trigger_flow', triggerLabel: `海报热区点击` },
    };

    updateBlock(blockId, (b) => ({
      ...b,
      overlays: [...(b.overlays || []), overlay],
    }));
    onSelectBlock(blockId, overlay.id);
  };

  const handleImageFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    onLoaded: (dataUrl: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoaded(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleOverlayPointerDown = (
    e: React.PointerEvent,
    blockId: string,
    overlay: PosterOverlay,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    const box = posterBoxRefs.current[blockId];
    if (!box) return;
    const rect = box.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelectBlock(blockId, overlay.id);
    setOverlayDrag({
      blockId,
      overlayId: overlay.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: overlay.x,
      origY: overlay.y,
      origW: overlay.w,
      origH: overlay.h,
      boxW: rect.width,
      boxH: rect.height,
    });
  };

  const handleOverlayPointerMove = (e: React.PointerEvent) => {
    if (!overlayDrag) return;
    const dxPct = ((e.clientX - overlayDrag.startX) / overlayDrag.boxW) * 100;
    const dyPct = ((e.clientY - overlayDrag.startY) / overlayDrag.boxH) * 100;

    updateBlock(overlayDrag.blockId, (b) => ({
      ...b,
      overlays: (b.overlays || []).map((ov) => {
        if (ov.id !== overlayDrag.overlayId) return ov;
        if (overlayDrag.mode === 'move') {
          return {
            ...ov,
            x: Math.max(0, Math.min(100 - ov.w, Math.round((overlayDrag.origX + dxPct) * 10) / 10)),
            y: Math.max(0, Math.min(100 - ov.h, Math.round((overlayDrag.origY + dyPct) * 10) / 10)),
          };
        }
        return {
          ...ov,
          w: Math.max(8, Math.min(100 - ov.x, Math.round((overlayDrag.origW + dxPct) * 10) / 10)),
          h: Math.max(6, Math.min(100 - ov.y, Math.round((overlayDrag.origH + dyPct) * 10) / 10)),
        };
      }),
    }));
  };

  const handleOverlayPointerUp = () => {
    setOverlayDrag(null);
  };

  const insertInlineAssetToken = (block: PageBlock, assetId: string, field: LedgerMetricField) => {
    const token = `{{asset:${assetId}:${field}}}`;
    updateBlock(block.id, (b) => {
      if (b.type === 'rich_text') {
        const nextHtml = `${b.richHtml || ''}<span style="color:#2563EB;font-weight:600">${token}</span>`;
        return {
          ...b,
          richHtml: nextHtml,
          text: extractPlainTextFromHtml(nextHtml),
        };
      }
      return {
        ...b,
        text: `${b.text || ''}${token}`,
      };
    });
  };

  // Standardized JSON Schema output (US-2.2)
  const pageSchemaJson = useMemo(() => {
    if (!activeCanvas) return '{}';
    const dataSources = draft.assets.map((a) => ({
      id: a.id,
      name: a.name,
      category: a.category,
    }));
    const bindings: Array<{ elementId: string; type: string; target: string }> = [];
    for (const blk of activeCanvas.blocks) {
      if (blk.assetId) {
        bindings.push({
          elementId: blk.id,
          type: 'state_subscription',
          target: `${blk.assetId}.${blk.metricField || 'available_balance'}`,
        });
      }
      if (blk.interaction && blk.interaction.actionType !== 'none') {
        bindings.push({
          elementId: blk.id,
          type: blk.interaction.actionType,
          target: blk.interaction.targetCanvasId || blk.interaction.triggerLabel || blk.id,
        });
      }
      for (const ov of blk.overlays || []) {
        if (ov.assetId) {
          bindings.push({
            elementId: ov.id,
            type: 'overlay_state',
            target: `${ov.assetId}.${ov.metricField || 'available_balance'}`,
          });
        }
        if (ov.interaction.actionType !== 'none') {
          bindings.push({
            elementId: ov.id,
            type: ov.interaction.actionType,
            target: ov.interaction.targetCanvasId || ov.interaction.triggerLabel || ov.id,
          });
        }
      }
    }
    return JSON.stringify(
      {
        canvasLayout: {
          id: activeCanvas.id,
          name: activeCanvas.name,
          kind: activeCanvas.kind,
          mobileBaseWidth: 750,
          desktopLayout: activeCanvas.desktopLayout,
          blockCount: activeCanvas.blocks.length,
        },
        dataSources,
        bindings,
      },
      null,
      2
    );
  }, [activeCanvas, draft.assets]);

  const renderAssetSelect = (
    value: string | undefined,
    onChange: (assetId: string) => void
  ) => (
    <select
      value={value || ''}
      onChange={(e) => {
        if (e.target.value === '__create_new__') {
          onRequestInlineAsset((created) => onChange(created.id));
        } else {
          onChange(e.target.value);
        }
      }}
      className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
    >
      <option value="">选择活动资产...</option>
      {draft.assets.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}（{a.unit}）
        </option>
      ))}
      <option value="__create_new__">+ 新建资产...</option>
    </select>
  );

  if (subView === 'topology') {
    return (
      <div className="h-full flex flex-col">
        <div className="px-5 py-2 bg-white border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            <button
              type="button"
              onClick={() => setSubView('editor')}
              className="px-3 py-1 text-xs font-medium text-[#64748B] hover:text-[#0F172A] rounded-md cursor-pointer"
            >
              混合画布装修
            </button>
            <button
              type="button"
              onClick={() => setSubView('topology')}
              className="px-3 py-1 text-xs font-medium bg-white text-[#0F172A] shadow-xs rounded-md cursor-pointer"
            >
              多页拓扑总览
            </button>
          </div>
          <span className="text-xs text-[#64748B]">虚线箭头实时反映页面跳转与弹窗/抽屉唤起关系</span>
        </div>
        <div className="flex-1 min-h-0">
          <PageTopologyView
            draft={draft}
            onUpdateCanvasPosition={(cid, pos) =>
              updateCanvas(cid, (c) => ({ ...c, topologyPos: pos }))
            }
            onAddCanvas={handleAddCanvas}
            onSelectCanvasAndElement={(cid, bid, ovId) => {
              onSelectCanvas(cid);
              onSelectBlock(bid || null, ovId || null);
              setSubView('editor');
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-[#F8FAFC]">
      {/* Sub-Toolbar */}
      <div className="px-4 py-2 bg-white border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            <button
              type="button"
              onClick={() => setSubView('editor')}
              className="px-3 py-1 text-xs font-medium bg-white text-[#0F172A] shadow-xs rounded-md whitespace-nowrap cursor-pointer"
            >
              混合画布装修
            </button>
            <button
              type="button"
              onClick={() => setSubView('topology')}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-[#64748B] hover:text-[#0F172A] rounded-md whitespace-nowrap cursor-pointer"
            >
              <Network className="w-3.5 h-3.5" />
              多页拓扑总览
            </button>
          </div>

          <div className="h-4 w-px bg-[#E2E8F0] hidden sm:block" />

          {/* Quick Insert Bar */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSlashMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              插入区块 / 动态元素（快捷键 /）
            </button>
            {slashMenuOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-72 bg-white border border-[#E2E8F0] rounded-xl shadow-lg p-2 z-40">
                <div className="text-[11px] font-medium text-[#64748B] px-2 py-1">
                  流式排版与海报区块
                </div>
                <div className="grid grid-cols-2 gap-1 mb-2">
                  {INSERT_ITEMS.filter((i) => i.group === 'layout').map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => handleInsertBlock(item.type)}
                      className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#0F172A] hover:bg-[#F8FAFC] rounded-md text-left cursor-pointer"
                    >
                      <span className="text-[#475569]">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
                <div className="border-t border-[#F1F5F9] pt-1.5">
                  <div className="text-[11px] font-medium text-[#64748B] px-2 py-1">
                    MVVM 动态绑定元素
                  </div>
                  <div className="grid grid-cols-1 gap-1">
                    {INSERT_ITEMS.filter((i) => i.group === 'dynamic').map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => handleInsertBlock(item.type)}
                        className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#2563EB] rounded-md text-left cursor-pointer"
                      >
                        <span className="text-[#2563EB]">{item.icon}</span>
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              handleInsertBlock('rich_text');
              setInspectorTab('style');
              onNotify?.('info', '已添加富文本块；也可在任意页面或弹窗画布上直接 Ctrl+V / ⌘V 粘贴');
            }}
            title="点击插入富文本块，或直接在页面/弹窗画布上按 Ctrl+V / ⌘V 粘贴"
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#334155] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-[#2563EB]" />
            粘贴富文本 (⌘V)
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Mobile / PC Canvas Switch */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            <button
              type="button"
              onClick={() => setViewportMode('mobile')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                viewportMode === 'mobile'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              移动端 750
            </button>
            <button
              type="button"
              onClick={() => setViewportMode('pc')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                viewportMode === 'pc'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              PC 桌面端
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSchemaModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" />
            页面 Schema
          </button>
        </div>
      </div>

      {/* Main 3-Column Studio Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Sidebar: Pages, Component Layer Tree & Quick Add Palette */}
        <aside className="w-64 shrink-0 bg-white border-r border-[#E2E8F0] flex flex-col overflow-hidden">
          {/* Left Sidebar 2-Tab Bar */}
          <div className="shrink-0 grid grid-cols-2 px-2 border-b border-[#E2E8F0] bg-white">
            <button
              type="button"
              onClick={() => setLeftSidebarTab('layers')}
              className={`py-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                leftSidebarTab === 'layers'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              页面与图层
            </button>
            <button
              type="button"
              onClick={() => setLeftSidebarTab('palette')}
              className={`py-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                leftSidebarTab === 'palette'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              添加组件
            </button>
          </div>

          {leftSidebarTab === 'layers' ? (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* Top Section: Pages & Standalone Overlays */}
              <div className="shrink-0 max-h-[38%] overflow-y-auto border-b border-[#E2E8F0]">
                {/* Pages Section */}
                <div className="p-3 border-b border-[#F1F5F9]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-[#475569]">
                      活动页面（{pages.length}）
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddCanvas('page')}
                      title="新建页面"
                      className="p-1 text-[#2563EB] hover:bg-[#EFF6FF] rounded cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    {pages.map((p) => {
                      const active = activeCanvas?.id === p.id;
                      return (
                        <div
                          key={p.id}
                          className={`group flex items-center justify-between px-2 py-1.5 rounded-lg text-xs transition-colors ${
                            active
                              ? 'bg-[#EFF6FF] text-[#1D4ED8] font-medium'
                              : 'text-[#334155] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {renamingCanvasId === p.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={renameText}
                              onChange={(e) => setRenameText(e.target.value)}
                              onBlur={() => {
                                if (renameText.trim()) {
                                  updateCanvas(p.id, (c) => ({ ...c, name: renameText.trim() }));
                                }
                                setRenamingCanvasId(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  if (renameText.trim()) {
                                    updateCanvas(p.id, (c) => ({ ...c, name: renameText.trim() }));
                                  }
                                  setRenamingCanvasId(null);
                                }
                              }}
                              className="flex-1 bg-white border border-[#2563EB] rounded px-1.5 py-0.5 text-xs text-[#0F172A] focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectCanvas(p.id);
                                onSelectBlock(null, null);
                              }}
                              onDoubleClick={() => {
                                setRenamingCanvasId(p.id);
                                setRenameText(p.name);
                              }}
                              className="flex-1 flex items-center gap-1.5 text-left truncate cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{p.name}</span>
                              {p.isDefault && (
                                <span className="text-[10px] text-[#2563EB] shrink-0">· 入口</span>
                              )}
                            </button>
                          )}

                          <div className="hidden group-hover:flex items-center gap-0.5 ml-1">
                            {!p.isDefault && (
                              <button
                                type="button"
                                title="设为默认入口页"
                                onClick={() => handleSetDefaultPage(p.id)}
                                className="p-0.5 text-[#64748B] hover:text-[#2563EB] cursor-pointer"
                              >
                                <Star className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="复制页面"
                              onClick={() => handleDuplicateCanvas(p)}
                              className="p-0.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            {pages.length > 1 && (
                              <button
                                type="button"
                                title="删除页面"
                                onClick={() => handleDeleteCanvas(p)}
                                className="p-0.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Standalone Interactive Components (Modal / Drawer) */}
                <div className="p-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-[#475569]">
                      独立弹窗/抽屉（{overlaysList.length}）
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAddCanvas('modal')}
                        title="新建独立弹窗"
                        className="px-1.5 py-0.5 text-[11px] text-[#0F766E] hover:bg-[#F0FDFA] rounded cursor-pointer"
                      >
                        +弹窗
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddCanvas('drawer')}
                        title="新建独立抽屉"
                        className="px-1.5 py-0.5 text-[11px] text-[#0F766E] hover:bg-[#F0FDFA] rounded cursor-pointer"
                      >
                        +抽屉
                      </button>
                    </div>
                  </div>
                  {overlaysList.length === 0 ? (
                    <p className="text-[11px] text-[#94A3B8] leading-relaxed px-0.5">
                      弹窗与抽屉独立管理，可被页面或流程重复唤起。
                    </p>
                  ) : (
                    <div className="space-y-0.5">
                      {overlaysList.map((ov) => {
                        const active = activeCanvas?.id === ov.id;
                        return (
                          <div
                            key={ov.id}
                            className={`group flex items-center justify-between px-2 py-1.5 rounded-lg text-xs transition-colors ${
                              active
                                ? 'bg-[#F0FDFA] text-[#0F766E] font-medium'
                                : 'text-[#334155] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onSelectCanvas(ov.id);
                                onSelectBlock(null, null);
                              }}
                              className="flex-1 flex items-center gap-1.5 text-left truncate cursor-pointer"
                            >
                              {ov.kind === 'modal' ? (
                                <SquareStack className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <PanelRight className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span className="truncate">{ov.name}</span>
                            </button>
                            <button
                              type="button"
                              title="删除组件"
                              onClick={() => handleDeleteCanvas(ov)}
                              className="hidden group-hover:block p-0.5 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Primary Section: Current Page Component Layer Tree */}
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="px-3 pt-3 pb-2 shrink-0 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      页面组件图层（{activeCanvas?.blocks.length || 0}）
                    </span>
                    <button
                      type="button"
                      onClick={() => setLeftSidebarTab('palette')}
                      title="添加页面组件"
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-medium text-[#2563EB] hover:bg-[#EFF6FF] rounded cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      添加
                    </button>
                  </div>

                  {activeCanvas && activeCanvas.blocks.length > 0 && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={layerSearch}
                        onChange={(e) => setLayerSearch(e.target.value)}
                        placeholder="按名称/类型定位组件..."
                        className="w-full pl-7 pr-6 py-1 text-[11px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#2563EB]"
                      />
                      {layerSearch && (
                        <button
                          type="button"
                          onClick={() => setLayerSearch('')}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
                  {!activeCanvas || activeCanvas.blocks.length === 0 ? (
                    <div className="px-2 py-6 text-center space-y-2">
                      <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                        当前画板还没有组件，添加后会按 Z 层级展示在此处，方便随时定位被遮挡元素。
                      </p>
                      <button
                        type="button"
                        onClick={() => setLeftSidebarTab('palette')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        添加页面组件
                      </button>
                    </div>
                  ) : sortedCanvasLayers.length === 0 ? (
                    <div className="px-2 py-6 text-center text-[11px] text-[#94A3B8]">
                      未找到匹配的组件
                    </div>
                  ) : (
                    sortedCanvasLayers.map(({ block, index, layout }) => {
                      const isRowSelected = selectedBlockId === block.id && !selectedOverlayId;
                      const isParentOfSelectedOverlay =
                        selectedBlockId === block.id && Boolean(selectedOverlayId);
                      return (
                        <div key={block.id} className="space-y-0.5">
                          <div
                            onClick={() => handleLocateElement(block.id, null)}
                            className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg text-xs border transition-colors cursor-pointer ${
                              isRowSelected
                                ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] font-medium'
                                : isParentOfSelectedOverlay
                                ? 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0]'
                                : 'border-transparent text-[#334155] hover:bg-[#F8FAFC] hover:border-[#E2E8F0]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <span
                                className={
                                  isRowSelected ? 'text-[#2563EB]' : 'text-[#64748B]'
                                }
                              >
                                {getBlockIcon(block.type)}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="truncate leading-tight">
                                  {getBlockDefaultLabel(block)}
                                </div>
                                <div className="text-[10px] text-[#94A3B8] font-mono ae-tabular truncate">
                                  {getBlockTypeLabel(block.type)} · Z{layout.zIndex}
                                </div>
                              </div>
                            </div>

                            <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                title="置顶（移至最上层）"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleBringToFront(block.id, index);
                                  handleLocateElement(block.id, null);
                                }}
                                className="p-0.5 text-[#64748B] hover:text-[#2563EB] rounded cursor-pointer"
                              >
                                <ArrowUpToLine className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="上移一层"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAdjustZIndex(block.id, index, 1);
                                }}
                                className="p-0.5 text-[#64748B] hover:text-[#2563EB] rounded cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="下移一层"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAdjustZIndex(block.id, index, -1);
                                }}
                                className="p-0.5 text-[#64748B] hover:text-[#2563EB] rounded cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="删除组件"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteBlock(block.id);
                                }}
                                className="p-0.5 text-[#64748B] hover:text-[#DC2626] rounded cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Nested Poster Overlays */}
                          {block.type === 'poster' &&
                            block.overlays &&
                            block.overlays.length > 0 && (
                              <div className="pl-5 space-y-0.5">
                                {block.overlays.map((ov) => {
                                  const ovActive =
                                    selectedBlockId === block.id && selectedOverlayId === ov.id;
                                  return (
                                    <button
                                      key={ov.id}
                                      type="button"
                                      onClick={() => handleLocateElement(block.id, ov.id)}
                                      className={`w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] text-left border transition-colors cursor-pointer ${
                                        ovActive
                                          ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] font-medium'
                                          : 'border-transparent text-[#475569] hover:bg-[#F8FAFC]'
                                      }`}
                                    >
                                      <span className="truncate">
                                        ↳ {ov.label || '海报浮层'}
                                      </span>
                                      <span className="text-[10px] text-[#94A3B8] shrink-0">
                                        {ov.kind === 'hotspot'
                                          ? '热区'
                                          : ov.kind === 'image_button'
                                          ? '切图按钮'
                                          : '动态数值'}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Add Component Palette Tab */
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              <div>
                <div className="text-[11px] font-semibold text-[#64748B] mb-1.5 px-1">
                  基础排版与视觉区块
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {INSERT_ITEMS.filter((i) => i.group === 'layout').map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => handleInsertBlock(item.type)}
                      className="flex items-center gap-2 px-2.5 py-2 text-xs text-[#334155] hover:bg-[#F8FAFC] hover:text-[#2563EB] border border-transparent hover:border-[#E2E8F0] rounded-lg text-left transition-colors cursor-pointer"
                    >
                      <span className="text-[#64748B]">{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#F1F5F9]">
                <div className="text-[11px] font-semibold text-[#64748B] mb-1.5 px-1">
                  动态数据与交互组件
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {INSERT_ITEMS.filter((i) => i.group === 'dynamic').map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => handleInsertBlock(item.type)}
                      className="flex items-center gap-2 px-2.5 py-2 text-xs text-[#334155] hover:bg-[#EFF6FF] hover:text-[#2563EB] border border-transparent hover:border-[#BFDBFE] rounded-lg text-left transition-colors cursor-pointer"
                    >
                      <span className="text-[#2563EB]">{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Center Hybrid Artboard Canvas + Linked Modals/Drawers Flow Stage */}
        <main
          className="flex-1 overflow-auto ae-dot-grid p-6 flex justify-center items-start"
          onClick={() => {
            onSelectBlock(null, null);
            setSlashMenuOpen(false);
          }}
        >
          {activeCanvas && (
            <div
              ref={artboardFlowWrapperRef}
              className={`relative flex items-start gap-20 shrink-0 ${
                activeCanvas.kind === 'modal'
                  ? 'my-auto'
                  : activeCanvas.kind === 'drawer'
                  ? 'mt-auto'
                  : ''
              }`}
            >
              <div
                onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: activeCanvas.backgroundColor,
                backgroundImage: activeCanvas.backgroundImageUrl
                  ? `url(${activeCanvas.backgroundImageUrl})`
                  : undefined,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
              className={`border border-[#CBD5E1] transition-all flex flex-col ${
                activeCanvas.kind === 'modal'
                  ? 'w-[360px] rounded-2xl shadow-lg'
                  : activeCanvas.kind === 'drawer'
                  ? 'w-[375px] rounded-t-2xl shadow-md'
                  : viewportMode === 'mobile'
                  ? 'w-[375px] rounded-2xl min-h-[600px] shadow-xs'
                  : activeCanvas.desktopLayout === 'full'
                  ? 'w-full max-w-[960px] rounded-xl min-h-[600px] shadow-xs'
                  : 'w-[720px] rounded-xl min-h-[600px] shadow-xs'
              }`}
            >
              {/* Artboard Header Strip */}
              <div className="px-4 py-2.5 border-b border-[#E2E8F0]/80 bg-white/90 rounded-t-2xl flex items-center justify-between text-xs text-[#64748B]">
                <span className="font-medium text-[#0F172A] truncate">
                  {activeCanvas.kind === 'page'
                    ? '页面'
                    : activeCanvas.kind === 'modal'
                    ? '独立弹窗'
                    : '独立抽屉'}{' '}
                  · {activeCanvas.name}
                </span>
                <span className="font-mono text-[11px] ae-tabular shrink-0">
                  {activeCanvas.kind !== 'page'
                    ? `弹性高度 · ${Math.round(
                        computeElasticOverlayHeight(activeCanvas.blocks, 48, 220)
                      )}px`
                    : viewportMode === 'mobile'
                    ? '750px 等比'
                    : activeCanvas.desktopLayout === 'full'
                    ? 'PC 通栏'
                    : 'PC 居中'}
                </span>
              </div>

              {/* Freeform Draggable & Resizable Canvas Stage */}
              <div
                ref={artboardStageRef}
                onPointerMove={handleBlockPointerMove}
                onPointerUp={handleBlockPointerUp}
                style={{
                  minHeight:
                    activeCanvas.kind === 'page'
                      ? computeCanvasHeight(activeCanvas.blocks, 620)
                      : computeElasticOverlayHeight(activeCanvas.blocks, 48, 220),
                }}
                className="relative flex-1 w-full select-none"
              >
                {/* Center Snap Alignment Guide */}
                {centerSnapped && (
                  <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px border-l border-dashed border-[#2563EB] z-40" />
                )}

                {activeCanvas.blocks.length === 0 ? (
                  <div className="m-4 border border-dashed border-[#CBD5E1] rounded-xl py-16 px-6 text-center bg-white/85">
                    <p className="text-sm font-medium text-[#0F172A]">
                      自由拖拽画布，任意摆放与缩放页面元素
                    </p>
                    <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                      所有元素均支持在画布内自由拖动坐标（X/Y）、拖拽右下角缩放宽高及调整层级（Z），不再局限于自上而下排列。
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleInsertBlock('heading')}
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] hover:border-[#2563EB] hover:text-[#2563EB] rounded-lg cursor-pointer"
                      >
                        + 添加标题
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleInsertBlock('rich_text');
                          setInspectorTab('style');
                        }}
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] hover:border-[#2563EB] hover:text-[#2563EB] rounded-lg cursor-pointer"
                      >
                        + 富文本（支持 ⌘V 粘贴）
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInsertBlock('poster')}
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] hover:border-[#2563EB] hover:text-[#2563EB] rounded-lg cursor-pointer"
                      >
                        + 自由视觉海报块
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInsertBlock('action_button')}
                        className="px-3 py-1.5 text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                      >
                        + 交互触发按钮
                      </button>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] mt-3">
                      提示：也可直接在当前{activeCanvas.kind === 'modal' ? '弹窗' : activeCanvas.kind === 'drawer' ? '抽屉' : '页面'}画布按 Ctrl+V / ⌘V 粘贴富文本并保留样式
                    </p>
                  </div>
                ) : (
                  activeCanvas.blocks.map((block, idx) => {
                    const isSelected = selectedBlockId === block.id;
                    const layout = resolveBlockLayout(block, idx);

                    return (
                      <div
                        key={block.id}
                        ref={(el) => {
                          blockDomRefs.current[block.id] = el;
                        }}
                        onPointerDown={(e) => handleBlockPointerDown(e, block, idx, 'move')}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectBlock(block.id, null);
                        }}
                        style={{
                          left: `${layout.x}%`,
                          top: `${layout.y}px`,
                          width: `${layout.w}%`,
                          height:
                            (block.type === 'action_button' && block.buttonImageUrl) ||
                            (block.type === 'image' && block.imageUrl)
                              ? `${layout.h}px`
                              : undefined,
                          minHeight: `${layout.h}px`,
                          zIndex: isSelected ? maxCanvasZ + 20 : layout.zIndex,
                        }}
                        className={`absolute group rounded-lg transition-shadow cursor-move ${
                          isSelected
                            ? 'ring-2 ring-[#2563EB] bg-white/30'
                            : 'hover:ring-1 hover:ring-[#2563EB]/60'
                        }`}
                      >
                        {/* Floating Freeform Block Controls */}
                        {isSelected && (
                          <div className="absolute -top-7 left-0 right-0 z-30 flex items-center justify-between gap-1 pointer-events-none">
                            <div
                              onPointerDown={(e) =>
                                handleBlockPointerDown(e, block, idx, 'move', true)
                              }
                              className="pointer-events-auto inline-flex items-center gap-1 bg-[#2563EB] text-white px-2 py-0.5 rounded-md text-[10px] font-mono ae-tabular shadow-sm cursor-grab active:cursor-grabbing whitespace-nowrap"
                            >
                              <Move className="w-3 h-3" />
                              X:{layout.x}% Y:{layout.y}px · Z{layout.zIndex}
                            </div>
                            <div
                              data-block-action="true"
                              className="pointer-events-auto flex items-center gap-0.5 bg-[#0F172A] text-white px-1.5 py-0.5 rounded-md text-[11px] shadow-sm"
                            >
                              <button
                                type="button"
                                title="置顶（移至最上层）"
                                onClick={() => handleBringToFront(block.id, idx)}
                                className="p-0.5 hover:text-[#93C5FD] cursor-pointer"
                              >
                                <ArrowUpToLine className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="上移一层"
                                onClick={() => handleAdjustZIndex(block.id, idx, 1)}
                                className="p-0.5 hover:text-[#93C5FD] cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="下移一层"
                                onClick={() => handleAdjustZIndex(block.id, idx, -1)}
                                className="p-0.5 hover:text-[#93C5FD] cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="复制元素"
                                onClick={() => handleDuplicateBlock(block, idx)}
                                className="p-0.5 hover:text-[#93C5FD] cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                title="删除元素"
                                onClick={() => handleDeleteBlock(block.id)}
                                className="p-0.5 hover:text-[#FCA5A5] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Corner Resize Handle */}
                        {isSelected && (
                          <div
                            onPointerDown={(e) =>
                              handleBlockPointerDown(e, block, idx, 'resize', true)
                            }
                            title="拖拽缩放宽高"
                            className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-[#2563EB] border-2 border-white rounded-sm shadow-xs cursor-nwse-resize z-30"
                          />
                        )}

                        {/* Block Content Renderers */}
                        <div
                          style={{
                            paddingTop: block.style.paddingY,
                            paddingBottom: block.style.paddingY,
                            paddingLeft: block.style.paddingX,
                            paddingRight: block.style.paddingX,
                            borderRadius: block.style.borderRadius,
                            backgroundColor: block.style.backgroundColor,
                            color: block.style.textColor,
                            textAlign: block.style.textAlign,
                          }}
                          className="w-full h-full"
                        >
                          {block.type === 'heading' && (
                            <input
                              type="text"
                              value={block.text || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val.endsWith('/')) setSlashMenuOpen(true);
                                updateBlock(block.id, (b) => ({ ...b, text: val }));
                              }}
                              style={{
                                fontSize: block.style.fontSize,
                                textAlign: block.style.textAlign,
                                color: block.style.textColor,
                              }}
                              className="w-full font-semibold bg-transparent focus:outline-none"
                            />
                          )}

                          {block.type === 'paragraph' && (
                            <textarea
                              rows={2}
                              value={block.text || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val.endsWith('/')) setSlashMenuOpen(true);
                                updateBlock(block.id, (b) => ({ ...b, text: val }));
                              }}
                              onPaste={(e) => {
                                const rawHtml = e.clipboardData.getData('text/html');
                                if (rawHtml && hasRichFormatting(rawHtml)) {
                                  const safeHtml = sanitizeRichHtml(rawHtml);
                                  if (safeHtml) {
                                    e.preventDefault();
                                    const plainText = extractPlainTextFromHtml(safeHtml);
                                    const estH = estimateRichTextHeight(safeHtml, 320);
                                    updateBlock(block.id, (b) => {
                                      const cur = resolveBlockLayout(b, idx);
                                      return {
                                        ...b,
                                        type: 'rich_text',
                                        richHtml: safeHtml,
                                        text: plainText,
                                        layout: { ...cur, h: Math.max(cur.h, estH) },
                                      };
                                    });
                                    setInspectorTab('style');
                                    onNotify?.('success', '已自动转为富文本并保留粘贴样式');
                                    window.setTimeout(() => syncRichTextBlockHeight(block.id), 60);
                                  }
                                }
                              }}
                              style={{
                                fontSize: block.style.fontSize,
                                textAlign: block.style.textAlign,
                                color: block.style.textColor,
                              }}
                              className="w-full bg-transparent resize-y focus:outline-none leading-relaxed"
                            />
                          )}

                          {block.type === 'rich_text' && (
                            <div
                              onClick={() => setInspectorTab('style')}
                              className="w-full select-text"
                            >
                              <RichTextView
                                html={block.richHtml}
                                fallbackText={block.text || '点击右侧富文本编辑器输入或粘贴带样式内容'}
                                baseStyle={{
                                  fontSize: block.style.fontSize,
                                  color: block.style.textColor,
                                  textAlign: block.style.textAlign,
                                }}
                              />
                            </div>
                          )}

                          {block.type === 'divider' && (
                            <hr className="border-t border-[#CBD5E1]" />
                          )}

                          {block.type === 'columns' && (
                            <div className="grid grid-cols-2 gap-3 text-left">
                              <div className="p-3 bg-white rounded-lg border border-[#E2E8F0]">
                                <div className="text-xs font-semibold text-[#0F172A]">
                                  {block.leftTitle}
                                </div>
                                <div className="text-xs text-[#64748B] mt-1 leading-relaxed">
                                  {block.leftBody}
                                </div>
                              </div>
                              <div className="p-3 bg-white rounded-lg border border-[#E2E8F0]">
                                <div className="text-xs font-semibold text-[#0F172A]">
                                  {block.rightTitle}
                                </div>
                                <div className="text-xs text-[#64748B] mt-1 leading-relaxed">
                                  {block.rightBody}
                                </div>
                              </div>
                            </div>
                          )}

                          {block.type === 'image' && (
                            <div className="w-full h-full overflow-hidden">
                              {block.imageUrl ? (
                                <img
                                  src={block.imageUrl}
                                  alt={block.imageAlt || '自定义切图'}
                                  draggable={false}
                                  style={{ borderRadius: block.style.borderRadius }}
                                  className="w-full h-full object-cover select-none pointer-events-none"
                                />
                              ) : (
                                <div className="py-10 px-4 border border-dashed border-[#CBD5E1] rounded-lg bg-[#F8FAFC] text-center">
                                  <ImageIcon className="w-6 h-6 text-[#94A3B8] mx-auto mb-1.5" />
                                  <p className="text-xs text-[#64748B]">
                                    自定义切图区块 · 请在右侧属性栏上传本地切图
                                  </p>
                                </div>
                              )}
                            </div>
                          )}

                          {block.type === 'dynamic_metric' && (
                            <div className="border border-[#E2E8F0] rounded-lg p-3 bg-white">
                              <div className="text-xs text-[#64748B]">{block.metricLabel}</div>
                              <div className="text-2xl font-mono font-semibold text-[#0F172A] ae-tabular mt-0.5">
                                0
                                <span className="text-xs font-normal text-[#64748B] ml-1">
                                  {draft.assets.find((a) => a.id === block.assetId)?.unit || ''}
                                </span>
                              </div>
                            </div>
                          )}

                          {block.type === 'progress_bar' && (
                            <div className="border border-[#E2E8F0] rounded-lg p-3 bg-white text-left">
                              <div className="flex items-center justify-between text-xs mb-2">
                                <span className="font-medium text-[#0F172A]">{block.progressTitle}</span>
                                <span className="font-mono text-[#64748B] ae-tabular">
                                  0 / {block.progressTarget || 100}
                                </span>
                              </div>
                              <div className="h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: '36%',
                                    backgroundColor: block.progressColor || '#2563EB',
                                  }}
                                />
                              </div>
                            </div>
                          )}

                          {block.type === 'action_button' && (
                            <div className="w-full h-full flex items-center justify-center overflow-hidden">
                              {block.buttonImageUrl ? (
                                <img
                                  src={block.buttonImageUrl}
                                  alt={block.buttonText || '异形按钮'}
                                  draggable={false}
                                  style={{
                                    borderRadius: block.style.borderRadius,
                                    objectFit: block.buttonImageFit || 'contain',
                                  }}
                                  className="w-full h-full select-none pointer-events-none"
                                />
                              ) : (
                                <div
                                  style={{
                                    backgroundColor: block.buttonBgColor || '#2563EB',
                                    color: block.buttonTextColor || '#FFFFFF',
                                    borderRadius: block.style.borderRadius,
                                  }}
                                  className="w-full py-2.5 px-4 text-sm font-medium text-center"
                                >
                                  {block.buttonText || '点击按钮'}
                                </div>
                              )}
                            </div>
                          )}

                          {block.type === 'repeater' && (
                            <div className="border border-[#E2E8F0] rounded-lg p-3 bg-white text-left">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-semibold text-[#0F172A]">
                                  {block.repeaterTitle || '动态列表容器'}
                                </span>
                              </div>
                              <div className="space-y-1.5">
                                {[
                                  { rank: 1, name: '{{item.nickname}}', score: '{{item.score}}' },
                                  { rank: 2, name: '示例行 2（运行时自动填充）', score: '95' },
                                ].map((row) => (
                                  <div
                                    key={row.rank}
                                    style={{ backgroundColor: block.repeaterItemBg || '#F8FAFC' }}
                                    className="flex items-center justify-between px-3 py-2 rounded-md border border-[#E2E8F0]/70 text-xs"
                                  >
                                    <div className="flex items-center gap-2">
                                      {block.repeaterShowRank && (
                                        <span className="font-mono font-semibold text-[#2563EB] w-4">
                                          {row.rank}
                                        </span>
                                      )}
                                      <span className="text-[#0F172A]">{row.name}</span>
                                    </div>
                                    <span className="font-mono text-[#475569] ae-tabular">
                                      {row.score} {block.repeaterScoreLabel || ''}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {block.type === 'poster' && (
                            <div>
                              <div
                                ref={(el) => {
                                  posterBoxRefs.current[block.id] = el;
                                }}
                                onPointerMove={handleOverlayPointerMove}
                                onPointerUp={handleOverlayPointerUp}
                                style={{
                                  height: block.posterHeight || 320,
                                  borderRadius: block.style.borderRadius,
                                }}
                                className="relative w-full overflow-hidden border border-[#CBD5E1] bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0]/60 to-[#DBEAFE]/50 select-none"
                              >
                                {block.imageUrl ? (
                                  <img
                                    src={block.imageUrl}
                                    alt={block.imageAlt || '视觉海报'}
                                    className="w-full h-full object-cover pointer-events-none"
                                  />
                                ) : (
                                  <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center pointer-events-none">
                                    <Layers className="w-6 h-6 text-[#64748B] mb-1.5" />
                                    <p className="text-xs font-medium text-[#334155]">
                                      自由视觉海报块（局部绝对坐标区）
                                    </p>
                                    <p className="text-[11px] text-[#64748B] mt-1">
                                      在右侧上传海报底图，并在上方自由叠加拖动透明热区、异形按钮或悬浮数值
                                    </p>
                                  </div>
                                )}

                                {/* Free Positioned Overlays */}
                                {(block.overlays || []).map((ov) => {
                                  const ovSelected = selectedOverlayId === ov.id;
                                  return (
                                    <div
                                      key={ov.id}
                                      ref={(el) => {
                                        overlayDomRefs.current[ov.id] = el;
                                      }}
                                      onPointerDown={(e) =>
                                        handleOverlayPointerDown(e, block.id, ov, 'move')
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onSelectBlock(block.id, ov.id);
                                      }}
                                      style={{
                                        left: `${ov.x}%`,
                                        top: `${ov.y}%`,
                                        width: `${ov.w}%`,
                                        height: `${ov.h}%`,
                                        zIndex: ov.zIndex,
                                        backgroundColor: ov.imageUrl
                                          ? 'transparent'
                                          : ov.backgroundColor,
                                        color: ov.textColor || '#FFFFFF',
                                        borderRadius: ov.borderRadius ?? 8,
                                      }}
                                      className={`absolute flex items-center justify-center text-xs font-medium cursor-move overflow-hidden ${
                                        ovSelected
                                          ? 'ring-2 ring-[#2563EB] ring-offset-1'
                                          : ov.kind === 'hotspot'
                                          ? 'border border-dashed border-[#2563EB]'
                                          : 'border border-white/40'
                                      }`}
                                    >
                                      {ov.imageUrl ? (
                                        <img
                                          src={ov.imageUrl}
                                          alt={ov.label}
                                          className="w-full h-full object-contain pointer-events-none"
                                        />
                                      ) : (
                                        <span className="truncate px-2 pointer-events-none">
                                          {ov.kind === 'live_badge'
                                            ? `${ov.prefixText || ''}0${ov.suffixText || ''}`
                                            : ov.label}
                                        </span>
                                      )}

                                      {/* Corner Resize Handle */}
                                      {ovSelected && (
                                        <div
                                          onPointerDown={(e) =>
                                            handleOverlayPointerDown(e, block.id, ov, 'resize')
                                          }
                                          className="absolute right-0 bottom-0 w-3.5 h-3.5 bg-[#2563EB] border-2 border-white rounded-tl cursor-nwse-resize"
                                        />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

              {/* Associated Modals / Drawers Linked From This Page (Complete Elastic-Height UI) */}
              {activeCanvas.kind === 'page' && linkedOverlayEntries.length > 0 && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-[280px] shrink-0 space-y-5 pt-1"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      主页面关联弹窗 / 抽屉（{linkedOverlayEntries.length}）
                    </span>
                    <span className="text-[11px] text-[#64748B]">点击卡片进入编辑</span>
                  </div>

                  {linkedOverlayEntries.map(({ canvas: ovCanvas, links }) => {
                    const isHighlighted = links.some(
                      (l) =>
                        l.sourceBlockId === selectedBlockId &&
                        (!l.sourceOverlayId || l.sourceOverlayId === selectedOverlayId)
                    );
                    const baseW = ovCanvas.kind === 'drawer' ? 375 : 360;
                    const cardPreviewW = 278; // 280px card minus 2px border
                    const scale = cardPreviewW / baseW;
                    const elasticRawH = computeElasticOverlayHeight(ovCanvas.blocks, 28, 128);
                    const scaledH = Math.ceil(elasticRawH * scale);

                    return (
                      <div
                        key={ovCanvas.id}
                        ref={(el) => {
                          linkedOverlayCardRefs.current[ovCanvas.id] = el;
                        }}
                        onClick={() => {
                          onSelectCanvas(ovCanvas.id);
                          onSelectBlock(null, null);
                        }}
                        className={`group rounded-2xl bg-white border transition-all cursor-pointer overflow-hidden shadow-xs ${
                          isHighlighted
                            ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20'
                            : 'border-[#CBD5E1] hover:border-[#0F766E]'
                        }`}
                      >
                        {/* Mini Artboard Header */}
                        <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {ovCanvas.kind === 'modal' ? (
                              <SquareStack className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                            ) : (
                              <PanelRight className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                            )}
                            <span className="text-xs font-semibold text-[#0F172A] truncate">
                              {ovCanvas.name}
                            </span>
                            <span className="text-[10px] text-[#0F766E] shrink-0">
                              {ovCanvas.kind === 'modal' ? '弹窗' : '抽屉'}
                            </span>
                          </div>
                          <span className="text-[11px] font-medium text-[#2563EB] group-hover:underline shrink-0">
                            编辑画板
                          </span>
                        </div>

                        {/* Complete Elastic-Height Visual Preview of Modal / Drawer UI */}
                        <div
                          style={{
                            width: cardPreviewW,
                            height: scaledH,
                            backgroundColor: ovCanvas.backgroundColor || '#FFFFFF',
                            backgroundImage: ovCanvas.backgroundImageUrl
                              ? `url(${ovCanvas.backgroundImageUrl})`
                              : undefined,
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                          }}
                          className="relative overflow-hidden"
                        >
                          {ovCanvas.blocks.length === 0 ? (
                            <div className="h-full flex items-center justify-center p-4">
                              <div className="w-full py-6 text-center text-[11px] text-[#94A3B8] border border-dashed border-[#E2E8F0] rounded-lg bg-white/80">
                                空白{ovCanvas.kind === 'modal' ? '弹窗' : '抽屉'} · 点击进入装修
                              </div>
                            </div>
                          ) : (
                            <div
                              style={{
                                width: baseW,
                                height: elasticRawH,
                                transform: `scale(${scale})`,
                                transformOrigin: 'top left',
                              }}
                              className="relative pointer-events-none select-none"
                            >
                              {ovCanvas.blocks.map((blk, blkIdx) => {
                                const l = resolveBlockLayout(blk, blkIdx);
                                return (
                                  <div
                                    key={blk.id}
                                    style={{
                                      left: `${l.x}%`,
                                      top: `${l.y}px`,
                                      width: `${l.w}%`,
                                      height:
                                        (blk.type === 'action_button' && blk.buttonImageUrl) ||
                                        (blk.type === 'image' && blk.imageUrl)
                                          ? `${l.h}px`
                                          : undefined,
                                      minHeight: `${l.h}px`,
                                      zIndex: l.zIndex,
                                      paddingTop: blk.style.paddingY,
                                      paddingBottom: blk.style.paddingY,
                                      paddingLeft: blk.style.paddingX,
                                      paddingRight: blk.style.paddingX,
                                      borderRadius: blk.style.borderRadius,
                                      backgroundColor: blk.style.backgroundColor,
                                      color: blk.style.textColor,
                                      textAlign: blk.style.textAlign,
                                    }}
                                    className="absolute"
                                  >
                                    {blk.type === 'heading' && (
                                      <div
                                        style={{
                                          fontSize: blk.style.fontSize,
                                          color: blk.style.textColor,
                                          textAlign: blk.style.textAlign,
                                        }}
                                        className="font-semibold leading-snug"
                                      >
                                        {blk.text || '弹窗标题'}
                                      </div>
                                    )}

                                    {blk.type === 'paragraph' && (
                                      <p
                                        style={{
                                          fontSize: blk.style.fontSize,
                                          color: blk.style.textColor,
                                          textAlign: blk.style.textAlign,
                                        }}
                                        className="leading-relaxed whitespace-pre-wrap"
                                      >
                                        {blk.text || '正文内容'}
                                      </p>
                                    )}

                                    {blk.type === 'rich_text' && (
                                      <RichTextView
                                        html={blk.richHtml}
                                        fallbackText={blk.text || '富文本内容'}
                                        baseStyle={{
                                          fontSize: blk.style.fontSize,
                                          color: blk.style.textColor,
                                          textAlign: blk.style.textAlign,
                                        }}
                                      />
                                    )}

                                    {blk.type === 'divider' && (
                                      <hr className="border-t border-[#CBD5E1]" />
                                    )}

                                    {blk.type === 'columns' && (
                                      <div className="grid grid-cols-2 gap-2.5 text-left">
                                        <div className="p-2.5 bg-white rounded-lg border border-[#E2E8F0]">
                                          <div className="text-xs font-semibold text-[#0F172A]">
                                            {blk.leftTitle}
                                          </div>
                                          <div className="text-[11px] text-[#64748B] mt-1">
                                            {blk.leftBody}
                                          </div>
                                        </div>
                                        <div className="p-2.5 bg-white rounded-lg border border-[#E2E8F0]">
                                          <div className="text-xs font-semibold text-[#0F172A]">
                                            {blk.rightTitle}
                                          </div>
                                          <div className="text-[11px] text-[#64748B] mt-1">
                                            {blk.rightBody}
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    {blk.type === 'image' && (
                                      <div className="w-full h-full overflow-hidden">
                                        {blk.imageUrl ? (
                                          <img
                                            src={blk.imageUrl}
                                            alt={blk.imageAlt || '切图'}
                                            style={{ borderRadius: blk.style.borderRadius }}
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          <div className="py-6 px-3 border border-dashed border-[#CBD5E1] rounded-lg bg-[#F8FAFC] text-center text-xs text-[#64748B]">
                                            自定义切图
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    {blk.type === 'dynamic_metric' && (
                                      <div className="border border-[#E2E8F0] rounded-lg p-3 bg-white">
                                        <div className="text-xs text-[#64748B]">
                                          {blk.metricLabel}
                                        </div>
                                        <div className="text-xl font-mono font-semibold text-[#0F172A] ae-tabular mt-0.5">
                                          0
                                          <span className="text-xs font-normal text-[#64748B] ml-1">
                                            {draft.assets.find((a) => a.id === blk.assetId)?.unit || ''}
                                          </span>
                                        </div>
                                      </div>
                                    )}

                                    {blk.type === 'progress_bar' && (
                                      <div className="border border-[#E2E8F0] rounded-lg p-3 bg-white text-left">
                                        <div className="flex items-center justify-between text-xs mb-1.5">
                                          <span className="font-medium text-[#0F172A]">
                                            {blk.progressTitle}
                                          </span>
                                          <span className="font-mono text-[#64748B] ae-tabular">
                                            0 / {blk.progressTarget || 100}
                                          </span>
                                        </div>
                                        <div className="h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                                          <div
                                            className="h-full rounded-full"
                                            style={{
                                              width: '36%',
                                              backgroundColor: blk.progressColor || '#2563EB',
                                            }}
                                          />
                                        </div>
                                      </div>
                                    )}

                                    {blk.type === 'action_button' && (
                                      <div className="w-full h-full flex items-center justify-center overflow-hidden">
                                        {blk.buttonImageUrl ? (
                                          <img
                                            src={blk.buttonImageUrl}
                                            alt={blk.buttonText || '异形按钮'}
                                            style={{
                                              borderRadius: blk.style.borderRadius,
                                              objectFit: blk.buttonImageFit || 'contain',
                                            }}
                                            className="w-full h-full"
                                          />
                                        ) : (
                                          <div
                                            style={{
                                              backgroundColor: blk.buttonBgColor || '#2563EB',
                                              color: blk.buttonTextColor || '#FFFFFF',
                                              borderRadius: blk.style.borderRadius,
                                            }}
                                            className="w-full py-2.5 px-4 text-sm font-medium text-center"
                                          >
                                            {blk.buttonText || '确认按钮'}
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    {blk.type === 'repeater' && (
                                      <div className="border border-[#E2E8F0] rounded-lg p-3 bg-white text-left">
                                        <div className="text-xs font-semibold text-[#0F172A] mb-1.5">
                                          {blk.repeaterTitle || '动态列表'}
                                        </div>
                                        <div className="space-y-1">
                                          {[1, 2].map((r) => (
                                            <div
                                              key={r}
                                              style={{ backgroundColor: blk.repeaterItemBg || '#F8FAFC' }}
                                              className="flex items-center justify-between px-2.5 py-1.5 rounded border border-[#E2E8F0]/70 text-xs"
                                            >
                                              <span className="text-[#0F172A]">示例项 {r}</span>
                                              <span className="font-mono text-[#475569]">100</span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {blk.type === 'poster' && (
                                      <div
                                        style={{
                                          height: blk.posterHeight || 220,
                                          borderRadius: blk.style.borderRadius,
                                        }}
                                        className="relative w-full overflow-hidden border border-[#CBD5E1] bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0]/60 to-[#DBEAFE]/50"
                                      >
                                        {blk.imageUrl && (
                                          <img
                                            src={blk.imageUrl}
                                            alt={blk.imageAlt || '海报'}
                                            className="w-full h-full object-cover"
                                          />
                                        )}
                                        {(blk.overlays || []).map((ov) => (
                                          <div
                                            key={ov.id}
                                            style={{
                                              left: `${ov.x}%`,
                                              top: `${ov.y}%`,
                                              width: `${ov.w}%`,
                                              height: `${ov.h}%`,
                                              zIndex: ov.zIndex,
                                              backgroundColor: ov.imageUrl
                                                ? 'transparent'
                                                : ov.backgroundColor,
                                              color: ov.textColor || '#FFFFFF',
                                              borderRadius: ov.borderRadius ?? 8,
                                            }}
                                            className="absolute flex items-center justify-center text-xs font-medium overflow-hidden"
                                          >
                                            {ov.imageUrl ? (
                                              <img
                                                src={ov.imageUrl}
                                                alt={ov.label}
                                                className="w-full h-full object-contain"
                                              />
                                            ) : (
                                              <span className="truncate px-1">{ov.label}</span>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Flow Trigger Metadata Footer */}
                        <div className="px-3.5 py-2 border-t border-[#F1F5F9] bg-[#F8FAFC] space-y-1">
                          {links.map((lnk) => (
                            <div
                              key={lnk.id}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="text-[#475569] truncate">
                                {lnk.viaFlow
                                  ? `流程「${lnk.flowName}」${lnk.branchNote ? `· ${lnk.branchNote}` : ''}`
                                  : `旧版直连 · ${lnk.sourceLabel}`}
                              </span>
                              {lnk.viaFlow && lnk.flowId && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const bound = findBoundFlowForElement(draft, lnk.sourceElementId);
                                    onOpenBoundFlow(lnk.flowId!, bound?.node.id || '');
                                  }}
                                  className="text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                                >
                                  看流程
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Live SVG Flow Arrows Connecting Trigger Buttons to Associated Modals/Drawers */}
              {activeCanvas.kind === 'page' && artboardConnectorLines.length > 0 && (
                <svg
                  className="pointer-events-none absolute inset-0 w-full h-full overflow-visible z-30"
                >
                  <defs>
                    <marker
                      id="ae-artboard-arrow-teal"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F766E" />
                    </marker>
                    <marker
                      id="ae-artboard-arrow-blue"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
                    </marker>
                  </defs>

                  {artboardConnectorLines.map(({ link, sx, sy, tx, ty }) => {
                    const isSelectedSource =
                      link.sourceBlockId === selectedBlockId &&
                      (!link.sourceOverlayId || link.sourceOverlayId === selectedOverlayId);
                    const stroke = isSelectedSource ? '#2563EB' : '#0F766E';
                    const marker = isSelectedSource
                      ? 'url(#ae-artboard-arrow-blue)'
                      : 'url(#ae-artboard-arrow-teal)';
                    const dx = Math.max(44, Math.abs(tx - sx) * 0.45);
                    const pathD = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;
                    const midX = (sx + tx) / 2;
                    const midY = (sy + ty) / 2;

                    return (
                      <g
                        key={link.id}
                        className="pointer-events-auto cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectBlock(link.sourceBlockId, link.sourceOverlayId || null);
                        }}
                      >
                        <path d={pathD} fill="none" stroke="transparent" strokeWidth={14} />
                        <path
                          d={pathD}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={isSelectedSource ? 2.4 : 1.8}
                          strokeDasharray="6 4"
                          markerEnd={marker}
                        />
                        <circle cx={sx} cy={sy} r={4} fill="#FFFFFF" stroke={stroke} strokeWidth={2} />
                        <foreignObject x={midX - 66} y={midY - 13} width={132} height={26}>
                          <div className="flex justify-center">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-medium bg-white border rounded shadow-2xs truncate max-w-[128px] ${
                                isSelectedSource
                                  ? 'border-[#93C5FD] text-[#1D4ED8]'
                                  : 'border-[#99F6E4] text-[#0F766E]'
                              }`}
                            >
                              {link.viaFlow ? '流程唤起' : '点击唤起'}
                              {link.branchNote ? `·${link.branchNote.replace('时', '')}` : ''}
                            </span>
                          </div>
                        </foreignObject>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          )}
        </main>

        {/* Draggable Splitter Handle for Right Inspector */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="拖动调整右侧面板宽度"
          title="左右拖动调整面板宽度，双击恢复默认"
          onPointerDown={(e) => {
            e.preventDefault();
            resizeStartRef.current = { startX: e.clientX, startWidth: rightPanelWidth };
            setIsResizingRight(true);
          }}
          onDoubleClick={() => setRightPanelWidth(340)}
          className={`w-1.5 shrink-0 cursor-col-resize relative group select-none transition-colors ${
            isResizingRight ? 'bg-[#2563EB]/25' : 'bg-transparent hover:bg-[#2563EB]/15'
          }`}
        >
          <div
            className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-px transition-colors ${
              isResizingRight ? 'bg-[#2563EB]' : 'bg-[#E2E8F0] group-hover:bg-[#2563EB]'
            }`}
          />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
            <span className="w-1 h-1 rounded-full bg-[#2563EB]" />
            <span className="w-1 h-1 rounded-full bg-[#2563EB]" />
            <span className="w-1 h-1 rounded-full bg-[#2563EB]" />
          </div>
        </div>

        {/* Right Property & Interaction Inspector (Resizable + Tabbed) */}
        <aside
          style={{ width: rightPanelWidth }}
          className="shrink-0 bg-white flex flex-col overflow-hidden"
        >
          {/* Inspector Header */}
          <div className="shrink-0 border-b border-[#E2E8F0] bg-[#FFFFFF]">
            <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2">
              {selectedOverlay && selectedBlock ? (
                <>
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-[#0F172A] truncate">
                      {selectedOverlay.label || '海报局部元素'}
                    </h3>
                    <p className="text-[11px] text-[#64748B]">
                      {selectedOverlay.kind === 'hotspot'
                        ? '透明交互热区'
                        : selectedOverlay.kind === 'image_button'
                        ? '异形切图按钮'
                        : '悬浮动态数值'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const hadBound = Boolean(findBoundFlowForElement(draft, selectedOverlay.id));
                      // Delete only the poster overlay UI element — preserve existing flows
                      updateBlock(selectedBlock.id, (b) => ({
                        ...b,
                        overlays: (b.overlays || []).filter((o) => o.id !== selectedOverlay.id),
                      }));
                      onSelectBlock(selectedBlock.id, null);
                      if (hadBound) {
                        onNotify?.(
                          'info',
                          '已删除海报热区元素，关联的已有流程已完整保留，可随时重新绑定'
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#94A3B8] hover:text-[#DC2626] p-1 shrink-0 cursor-pointer"
                    title="删除局部元素"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : selectedBlock ? (
                <>
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-[#0F172A] truncate">
                      {getBlockTypeLabel(selectedBlock.type)}
                    </h3>
                    <p className="text-[11px] text-[#64748B] font-mono truncate">
                      {selectedBlock.id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteBlock(selectedBlock.id)}
                    className="text-xs text-[#DC2626] hover:underline shrink-0 cursor-pointer"
                  >
                    删除元素
                  </button>
                </>
              ) : (
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-[#0F172A] truncate">
                    {activeCanvas?.name || '当前画板'}
                  </h3>
                  <p className="text-[11px] text-[#64748B]">未选中元素 · 画板级配置</p>
                </div>
              )}
            </div>

            {/* 2-Tab Bar: 元素属性样式 / 交互行为 */}
            <div className="grid grid-cols-2 px-2 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={() => setInspectorTab('style')}
                className={`py-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                  inspectorTab === 'style'
                    ? 'border-[#2563EB] text-[#2563EB]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                元素属性样式
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('interaction')}
                className={`py-2.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                  inspectorTab === 'interaction'
                    ? 'border-[#2563EB] text-[#2563EB]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <MousePointerClick className="w-3.5 h-3.5" />
                交互行为
                {((selectedOverlay &&
                  selectedOverlay.kind !== 'live_badge' &&
                  selectedOverlay.interaction.actionType !== 'none') ||
                  (!selectedOverlay &&
                    selectedBlock?.interaction &&
                    selectedBlock.interaction.actionType !== 'none')) && (
                  <span className="text-[10px] font-normal text-[#2563EB]">· 已配</span>
                )}
              </button>
            </div>
          </div>

          {/* Inspector Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {selectedOverlay && selectedBlock ? (
              inspectorTab === 'style' ? (
                /* Poster Overlay — 元素属性样式 */
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">显示名称 / 文案</label>
                    <input
                      type="text"
                      value={selectedOverlay.label}
                      onChange={(e) =>
                        updateBlock(selectedBlock.id, (b) => ({
                          ...b,
                          overlays: (b.overlays || []).map((o) =>
                            o.id === selectedOverlay.id ? { ...o, label: e.target.value } : o
                          ),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  {/* Relative Coordinates */}
                  <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2">
                    <div className="text-xs font-semibold text-[#0F172A]">相对海报定位坐标</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['x', 'X (%)'],
                          ['y', 'Y (%)'],
                          ['w', '宽 (%)'],
                          ['h', '高 (%)'],
                        ] as const
                      ).map(([key, lbl]) => (
                        <div key={key}>
                          <label className="block text-[11px] text-[#64748B] mb-1">{lbl}</label>
                          <input
                            type="number"
                            value={selectedOverlay[key]}
                            onChange={(e) =>
                              updateBlock(selectedBlock.id, (b) => ({
                                ...b,
                                overlays: (b.overlays || []).map((o) =>
                                  o.id === selectedOverlay.id
                                    ? { ...o, [key]: Number(e.target.value) }
                                    : o
                                ),
                              }))
                            }
                            className="w-full px-2 py-1 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {selectedOverlay.kind === 'image_button' && (
                    <div>
                      <label className="block text-xs text-[#475569] mb-1">上传异形按钮切图</label>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          选择图片文件
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleImageFileUpload(e, (url) =>
                                updateBlock(selectedBlock.id, (b) => ({
                                  ...b,
                                  overlays: (b.overlays || []).map((o) =>
                                    o.id === selectedOverlay.id ? { ...o, imageUrl: url } : o
                                  ),
                                }))
                              )
                            }
                          />
                        </label>
                        {selectedOverlay.imageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(selectedBlock.id, (b) => ({
                                ...b,
                                overlays: (b.overlays || []).map((o) =>
                                  o.id === selectedOverlay.id ? { ...o, imageUrl: '' } : o
                                ),
                              }))
                            }
                            className="text-xs text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                          >
                            移除切图
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedOverlay.kind === 'live_badge' && (
                    <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
                      <div className="text-xs font-semibold text-[#0F172A]">动态数值绑定</div>
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">绑定资产</label>
                        {renderAssetSelect(selectedOverlay.assetId, (assetId) =>
                          updateBlock(selectedBlock.id, (b) => ({
                            ...b,
                            overlays: (b.overlays || []).map((o) =>
                              o.id === selectedOverlay.id ? { ...o, assetId } : o
                            ),
                          }))
                        )}
                      </div>
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">读取账本口径</label>
                        <select
                          value={selectedOverlay.metricField || 'available_balance'}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              overlays: (b.overlays || []).map((o) =>
                                o.id === selectedOverlay.id
                                  ? { ...o, metricField: e.target.value as LedgerMetricField }
                                  : o
                              ),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        >
                          <option value="available_balance">当前可用余额</option>
                          <option value="total_earned">累计获得总量</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">前缀</label>
                          <input
                            type="text"
                            value={selectedOverlay.prefixText || ''}
                            onChange={(e) =>
                              updateBlock(selectedBlock.id, (b) => ({
                                ...b,
                                overlays: (b.overlays || []).map((o) =>
                                  o.id === selectedOverlay.id
                                    ? { ...o, prefixText: e.target.value }
                                    : o
                                ),
                              }))
                            }
                            className="w-full px-2 py-1 text-xs border border-[#E2E8F0] rounded"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">后缀</label>
                          <input
                            type="text"
                            value={selectedOverlay.suffixText || ''}
                            onChange={(e) =>
                              updateBlock(selectedBlock.id, (b) => ({
                                ...b,
                                overlays: (b.overlays || []).map((o) =>
                                  o.id === selectedOverlay.id
                                    ? { ...o, suffixText: e.target.value }
                                    : o
                                ),
                              }))
                            }
                            className="w-full px-2 py-1 text-xs border border-[#E2E8F0] rounded"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Poster Overlay — 交互行为 */
                <div className="space-y-4">
                  {selectedOverlay.kind === 'live_badge' ? (
                    <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs text-[#64748B] leading-relaxed">
                      悬浮动态数值用于实时订阅展示资产账本数值，不直接响应点击事件。如需在海报上触发点击交互，请叠加「透明点击热区」或「异形按钮切图」。
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                          点击交互方式
                        </label>
                        <select
                          value={
                            selectedOverlay.interaction.actionType === 'none'
                              ? 'none'
                              : 'trigger_flow'
                          }
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              overlays: (b.overlays || []).map((o) =>
                                o.id === selectedOverlay.id
                                  ? {
                                      ...o,
                                      interaction: {
                                        ...o.interaction,
                                        actionType: e.target.value as ButtonActionType,
                                        targetCanvasId:
                                          e.target.value === 'none'
                                            ? undefined
                                            : o.interaction.targetCanvasId,
                                        triggerLabel: o.interaction.triggerLabel || o.label,
                                      },
                                    }
                                  : o
                              ),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        >
                          <option value="none">无交互</option>
                          <option value="trigger_flow">触发流程（统一编排业务、唤起弹窗与跳转）</option>
                        </select>
                      </div>

                      {(selectedOverlay.interaction.actionType === 'open_overlay' ||
                        selectedOverlay.interaction.actionType === 'navigate_page') && (
                        <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg space-y-2">
                          <p className="text-[11px] text-[#92400E] leading-relaxed">
                            当前元素使用旧版直连
                            {selectedOverlay.interaction.actionType === 'open_overlay'
                              ? '唤起弹窗'
                              : '跳转页面'}
                            配置。为避免与流程编排冲突，建议一键转为「流程绑定」。
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedOverlay.interaction.targetCanvasId) {
                                handleSyncElementFlowTransition(
                                  selectedOverlay.id,
                                  selectedOverlay.interaction.triggerLabel || selectedOverlay.label,
                                  selectedOverlay.interaction.actionType === 'open_overlay'
                                    ? 'open_overlay'
                                    : 'navigate_page',
                                  selectedOverlay.interaction.targetCanvasId,
                                  {
                                    kind: 'overlay',
                                    blockId: selectedBlock.id,
                                    overlayId: selectedOverlay.id,
                                  }
                                );
                              } else {
                                updateBlock(selectedBlock.id, (b) => ({
                                  ...b,
                                  overlays: (b.overlays || []).map((o) =>
                                    o.id === selectedOverlay.id
                                      ? {
                                          ...o,
                                          interaction: {
                                            ...o.interaction,
                                            actionType: 'trigger_flow',
                                          },
                                        }
                                      : o
                                  ),
                                }));
                              }
                            }}
                            className="w-full py-1.5 px-2.5 text-xs font-medium text-[#92400E] bg-white hover:bg-[#FEF3C7] border border-[#FCD34D] rounded-md cursor-pointer"
                          >
                            一键转为流程绑定
                          </button>
                        </div>
                      )}

                      {selectedOverlay.interaction.actionType !== 'none' && (
                        <div className="space-y-2.5">
                          <div>
                            <label className="block text-xs text-[#475569] mb-1">
                              触发点标识名称
                            </label>
                            <input
                              type="text"
                              value={selectedOverlay.interaction.triggerLabel || ''}
                              onChange={(e) =>
                                updateBlock(selectedBlock.id, (b) => ({
                                  ...b,
                                  overlays: (b.overlays || []).map((o) =>
                                    o.id === selectedOverlay.id
                                      ? {
                                          ...o,
                                          interaction: {
                                            ...o.interaction,
                                            triggerLabel: e.target.value,
                                          },
                                        }
                                      : o
                                  ),
                                }))
                              }
                              placeholder={`点击「${selectedOverlay.label}」`}
                              className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>

                          {renderFlowBindingCard(
                            selectedOverlay.id,
                            selectedOverlay.interaction.triggerLabel || selectedOverlay.label,
                            {
                              kind: 'overlay',
                              blockId: selectedBlock.id,
                              overlayId: selectedOverlay.id,
                            }
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Flow-driven UI state bindings */}
                  {(() => {
                    const drivers = findUiDriversForElement(selectedOverlay.id);
                    return (
                      <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                        <div className="text-xs font-semibold text-[#0F172A]">
                          流程驱动的 UI 状态联动
                        </div>
                        {drivers.length === 0 ? (
                          <p className="text-[11px] text-[#64748B] leading-relaxed">
                            暂无流程节点修改此元素。可在「流程编排」中添加「更新元素状态/样式」组件绑定该元素。
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {drivers.map((d) => (
                              <div
                                key={`${d.flowId}-${d.nodeId}`}
                                className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg"
                              >
                                <div className="text-xs font-medium text-[#0F172A]">
                                  {d.flowName} · {d.nodeTitle}
                                </div>
                                <div className="text-[11px] text-[#64748B] mt-0.5">{d.summary}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )
            ) : selectedBlock ? (
              inspectorTab === 'style' ? (
                /* Selected PageBlock — 元素属性样式 */
                <div className="space-y-4">
                  {/* Freeform Position, Size & Layer Controls */}
                  {(() => {
                    const idx = activeCanvas.blocks.findIndex((b) => b.id === selectedBlock.id);
                    const cur = resolveBlockLayout(selectedBlock, Math.max(0, idx));
                    const setLayoutField = (patch: Partial<BlockLayout>) =>
                      updateBlock(selectedBlock.id, (b) => {
                        const nextLayout = { ...resolveBlockLayout(b, Math.max(0, idx)), ...patch };
                        return {
                          ...b,
                          posterHeight: b.type === 'poster' ? nextLayout.h : b.posterHeight,
                          layout: nextLayout,
                        };
                      });

                    return (
                      <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#0F172A]">
                            自由画布位置与尺寸
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setLayoutField({ x: Math.round(((100 - cur.w) / 2) * 10) / 10 })
                            }
                            className="text-[11px] text-[#2563EB] hover:underline cursor-pointer"
                          >
                            水平居中
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-[#64748B] mb-0.5">X (%)</label>
                            <input
                              type="number"
                              min={0}
                              max={100 - cur.w}
                              step={0.5}
                              value={cur.x}
                              onChange={(e) => setLayoutField({ x: Number(e.target.value) })}
                              className="w-full px-2 py-1 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[#64748B] mb-0.5">
                              Y (px)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={cur.y}
                              onChange={(e) =>
                                setLayoutField({ y: Math.max(0, Number(e.target.value)) })
                              }
                              className="w-full px-2 py-1 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[#64748B] mb-0.5">层级 Z</label>
                            <input
                              type="number"
                              min={1}
                              value={cur.zIndex}
                              onChange={(e) =>
                                setLayoutField({ zIndex: Math.max(1, Number(e.target.value)) })
                              }
                              className="w-full px-2 py-1 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[#64748B] mb-0.5">
                              宽度 (%)
                            </label>
                            <input
                              type="number"
                              min={14}
                              max={100}
                              step={1}
                              value={cur.w}
                              onChange={(e) =>
                                setLayoutField({
                                  w: Math.min(100, Math.max(14, Number(e.target.value))),
                                })
                              }
                              className="w-full px-2 py-1 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[#64748B] mb-0.5">
                              高度 (px)
                            </label>
                            <input
                              type="number"
                              min={28}
                              value={cur.h}
                              onChange={(e) =>
                                setLayoutField({ h: Math.max(28, Number(e.target.value)) })
                              }
                              className="w-full px-2 py-1 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Rich Text Editor & Paste Zone */}
                  {selectedBlock.type === 'rich_text' && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[#0F172A]">富文本内容与样式</div>
                      <RichTextEditor
                        value={selectedBlock.richHtml || plainTextToRichHtml(selectedBlock.text || '')}
                        onChange={(nextHtml, plainText) => {
                          updateBlock(selectedBlock.id, (b) => ({
                            ...b,
                            richHtml: nextHtml,
                            text: plainText,
                          }));
                        }}
                        onAutoFitHeight={() => syncRichTextBlockHeight(selectedBlock.id)}
                      />
                    </div>
                  )}

                  {/* Quick Convert Paragraph -> Rich Text */}
                  {selectedBlock.type === 'paragraph' && (
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#475569]">
                        需要粘贴保留字体颜色、加粗或列表样式？
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          updateBlock(selectedBlock.id, (b) => ({
                            ...b,
                            type: 'rich_text',
                            richHtml: plainTextToRichHtml(b.text || ''),
                          }));
                          onNotify?.('success', '已切换为富文本块，可直接粘贴保留样式');
                        }}
                        className="px-2 py-1 text-[11px] font-medium bg-white border border-[#CBD5E1] hover:border-[#2563EB] hover:text-[#2563EB] rounded-md shrink-0 cursor-pointer"
                      >
                        转为富文本
                      </button>
                    </div>
                  )}

                  {/* Text blocks: allow inserting inline dynamic asset tokens */}
                  {(selectedBlock.type === 'heading' ||
                    selectedBlock.type === 'paragraph' ||
                    selectedBlock.type === 'rich_text') && (
                    <div className="space-y-2.5">
                      <div className="text-xs font-medium text-[#475569]">插入行内动态资产值</div>
                      <div className="flex flex-wrap gap-1.5">
                        {draft.assets.length === 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              onRequestInlineAsset((created) =>
                                insertInlineAssetToken(selectedBlock, created.id, 'available_balance')
                              )
                            }
                            className="text-xs text-[#2563EB] hover:underline cursor-pointer"
                          >
                            + 新建并插入资产占位符
                          </button>
                        ) : (
                          draft.assets.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() =>
                                insertInlineAssetToken(selectedBlock, a.id, 'available_balance')
                              }
                              className="px-2 py-1 text-[11px] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] rounded cursor-pointer"
                            >
                              + {a.name}余额
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* Columns Block Settings */}
                  {selectedBlock.type === 'columns' && (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={selectedBlock.leftTitle || ''}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, (b) => ({ ...b, leftTitle: e.target.value }))
                        }
                        placeholder="左栏标题"
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                      />
                      <textarea
                        rows={2}
                        value={selectedBlock.leftBody || ''}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, (b) => ({ ...b, leftBody: e.target.value }))
                        }
                        placeholder="左栏正文"
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                      />
                      <input
                        type="text"
                        value={selectedBlock.rightTitle || ''}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, (b) => ({
                            ...b,
                            rightTitle: e.target.value,
                          }))
                        }
                        placeholder="右栏标题"
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                      />
                      <textarea
                        rows={2}
                        value={selectedBlock.rightBody || ''}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, (b) => ({ ...b, rightBody: e.target.value }))
                        }
                        placeholder="右栏正文"
                        className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                      />
                    </div>
                  )}

                  {/* Image Upload & Poster Settings */}
                  {(selectedBlock.type === 'image' || selectedBlock.type === 'poster') && (
                    <div className="space-y-2.5">
                      <label className="block text-xs font-medium text-[#475569]">
                        {selectedBlock.type === 'poster' ? '上传主视觉海报底图' : '上传自定义切图'}
                      </label>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          本地上传图片
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleImageFileUpload(e, (url) =>
                                updateBlock(selectedBlock.id, (b) => ({ ...b, imageUrl: url }))
                              )
                            }
                          />
                        </label>
                        {selectedBlock.imageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(selectedBlock.id, (b) => ({ ...b, imageUrl: '' }))
                            }
                            className="text-xs text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                          >
                            移除底图
                          </button>
                        )}
                      </div>

                      {selectedBlock.type === 'poster' && (
                        <>
                          <div>
                            <label className="block text-[11px] text-[#64748B] mb-1">
                              海报高度（px）
                            </label>
                            <input
                              type="number"
                              min={160}
                              max={760}
                              value={selectedBlock.posterHeight || 320}
                              onChange={(e) =>
                                updateBlock(selectedBlock.id, (b) => ({
                                  ...b,
                                  posterHeight: Number(e.target.value),
                                }))
                              }
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                            />
                          </div>

                          <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                            <div className="text-xs font-semibold text-[#0F172A]">
                              叠加局部定位元素（相对坐标）
                            </div>
                            <div className="grid grid-cols-1 gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAddPosterOverlay(selectedBlock.id, 'hotspot')}
                                className="px-2.5 py-1.5 text-xs text-left bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:text-[#2563EB] border border-[#E2E8F0] rounded-lg cursor-pointer"
                              >
                                + 叠加透明点击热区
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleAddPosterOverlay(selectedBlock.id, 'image_button')
                                }
                                className="px-2.5 py-1.5 text-xs text-left bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:text-[#2563EB] border border-[#E2E8F0] rounded-lg cursor-pointer"
                              >
                                + 叠加异形按钮切图
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleAddPosterOverlay(selectedBlock.id, 'live_badge')
                                }
                                className="px-2.5 py-1.5 text-xs text-left bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:text-[#2563EB] border border-[#E2E8F0] rounded-lg cursor-pointer"
                              >
                                + 叠加悬浮动态数值标签
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Dynamic Metric & Progress Bar */}
                  {(selectedBlock.type === 'dynamic_metric' ||
                    selectedBlock.type === 'progress_bar') && (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">显示标题</label>
                        <input
                          type="text"
                          value={
                            selectedBlock.type === 'dynamic_metric'
                              ? selectedBlock.metricLabel || ''
                              : selectedBlock.progressTitle || ''
                          }
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) =>
                              b.type === 'dynamic_metric'
                                ? { ...b, metricLabel: e.target.value }
                                : { ...b, progressTitle: e.target.value }
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">
                          订阅可用数据（资产）
                        </label>
                        {renderAssetSelect(selectedBlock.assetId, (assetId) =>
                          updateBlock(selectedBlock.id, (b) => ({ ...b, assetId }))
                        )}
                      </div>
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">账本取值口径</label>
                        <select
                          value={selectedBlock.metricField || 'available_balance'}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              metricField: e.target.value as LedgerMetricField,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        >
                          <option value="available_balance">当前可用余额（available_balance）</option>
                          <option value="total_earned">累计获得总量（total_earned）</option>
                        </select>
                      </div>
                      {selectedBlock.type === 'progress_bar' && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs text-[#475569] mb-1">目标上限值</label>
                            <input
                              type="number"
                              min={1}
                              value={selectedBlock.progressTarget || 100}
                              onChange={(e) =>
                                updateBlock(selectedBlock.id, (b) => ({
                                  ...b,
                                  progressTarget: Number(e.target.value),
                                }))
                              }
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-[#475569] mb-1">进度条颜色</label>
                            <input
                              type="color"
                              value={selectedBlock.progressColor || '#2563EB'}
                              onChange={(e) =>
                                updateBlock(selectedBlock.id, (b) => ({
                                  ...b,
                                  progressColor: e.target.value,
                                }))
                              }
                              className="w-full h-8 border border-[#E2E8F0] rounded-lg cursor-pointer"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Repeater Container Settings */}
                  {selectedBlock.type === 'repeater' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">列表标题</label>
                        <input
                          type="text"
                          value={selectedBlock.repeaterTitle || ''}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              repeaterTitle: e.target.value,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">动态数据源</label>
                        <select
                          value={selectedBlock.repeaterSource || 'leaderboard'}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              repeaterSource: e.target.value as 'leaderboard' | 'tasks' | 'teams',
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        >
                          <option value="leaderboard">活动实时排行榜（ZSet）</option>
                          <option value="teams">队伍总分榜</option>
                          <option value="tasks">任务进度列表</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">分值展示单位</label>
                        <input
                          type="text"
                          value={selectedBlock.repeaterScoreLabel || ''}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              repeaterScoreLabel: e.target.value,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-[#334155]">
                        <input
                          type="checkbox"
                          checked={selectedBlock.repeaterShowRank !== false}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              repeaterShowRank: e.target.checked,
                            }))
                          }
                        />
                        显示名次序号
                      </label>
                    </div>
                  )}

                  {/* Action Button Visual Properties */}
                  {selectedBlock.type === 'action_button' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">按钮文案</label>
                        <input
                          type="text"
                          value={selectedBlock.buttonText || ''}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              buttonText: e.target.value,
                              interaction: {
                                ...(b.interaction || { actionType: 'trigger_flow' }),
                                triggerLabel: `点击「${e.target.value}」`,
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">按钮背景色</label>
                          <input
                            type="color"
                            value={selectedBlock.buttonBgColor || '#2563EB'}
                            onChange={(e) =>
                              updateBlock(selectedBlock.id, (b) => ({
                                ...b,
                                buttonBgColor: e.target.value,
                              }))
                            }
                            className="w-full h-8 border border-[#E2E8F0] rounded-lg cursor-pointer"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">文字颜色</label>
                          <input
                            type="color"
                            value={selectedBlock.buttonTextColor || '#FFFFFF'}
                            onChange={(e) =>
                              updateBlock(selectedBlock.id, (b) => ({
                                ...b,
                                buttonTextColor: e.target.value,
                              }))
                            }
                            className="w-full h-8 border border-[#E2E8F0] rounded-lg cursor-pointer"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          或上传自定义异形按钮切图
                        </label>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] rounded-lg cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            上传切图
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleImageFileUpload(e, (url) => {
                                  const idx = activeCanvas.blocks.findIndex(
                                    (b) => b.id === selectedBlock.id
                                  );
                                  updateBlock(selectedBlock.id, (b) => {
                                    const cur = resolveBlockLayout(b, Math.max(0, idx));
                                    return {
                                      ...b,
                                      buttonImageUrl: url,
                                      buttonImageFit: b.buttonImageFit || 'contain',
                                      style: { ...b.style, paddingY: 0, paddingX: 0 },
                                      layout: { ...cur, h: Math.max(cur.h, 80) },
                                    };
                                  });
                                })
                              }
                            />
                          </label>
                          {selectedBlock.buttonImageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(selectedBlock.id, (b) => ({
                                  ...b,
                                  buttonImageUrl: '',
                                  style: { ...b.style, paddingY: 10, paddingX: 16 },
                                }))
                              }
                              className="text-xs text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                            >
                              恢复文字按钮
                            </button>
                          )}
                        </div>

                        {selectedBlock.buttonImageUrl && (() => {
                          const idx = activeCanvas.blocks.findIndex(
                            (b) => b.id === selectedBlock.id
                          );
                          const cur = resolveBlockLayout(selectedBlock, Math.max(0, idx));
                          const setBtnDim = (patch: Partial<BlockLayout>) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              layout: { ...resolveBlockLayout(b, Math.max(0, idx)), ...patch },
                            }));

                          return (
                            <div className="mt-2.5 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[#0F172A]">
                                  按钮图片尺寸与适配
                                </span>
                                <span className="text-[10px] text-[#64748B] font-mono ae-tabular">
                                  {cur.w}% × {cur.h}px
                                </span>
                              </div>

                              <div>
                                <div className="flex items-center justify-between text-[11px] text-[#64748B] mb-1">
                                  <span>图片宽度 (%)</span>
                                  <input
                                    type="number"
                                    min={14}
                                    max={100}
                                    value={cur.w}
                                    onChange={(e) =>
                                      setBtnDim({
                                        w: Math.min(100, Math.max(14, Number(e.target.value) || 14)),
                                      })
                                    }
                                    className="w-16 px-1.5 py-0.5 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded text-right"
                                  />
                                </div>
                                <input
                                  type="range"
                                  min={14}
                                  max={100}
                                  step={1}
                                  value={cur.w}
                                  onChange={(e) => setBtnDim({ w: Number(e.target.value) })}
                                  className="w-full accent-[#2563EB] cursor-pointer"
                                />
                              </div>

                              <div>
                                <div className="flex items-center justify-between text-[11px] text-[#64748B] mb-1">
                                  <span>图片高度 (px)</span>
                                  <input
                                    type="number"
                                    min={28}
                                    max={480}
                                    value={cur.h}
                                    onChange={(e) =>
                                      setBtnDim({
                                        h: Math.min(480, Math.max(28, Number(e.target.value) || 28)),
                                      })
                                    }
                                    className="w-16 px-1.5 py-0.5 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded text-right"
                                  />
                                </div>
                                <input
                                  type="range"
                                  min={28}
                                  max={480}
                                  step={2}
                                  value={Math.min(480, cur.h)}
                                  onChange={(e) => setBtnDim({ h: Number(e.target.value) })}
                                  className="w-full accent-[#2563EB] cursor-pointer"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] text-[#64748B] mb-1">
                                  缩放适配方式
                                </label>
                                <div className="grid grid-cols-3 gap-1 p-1 bg-[#E2E8F0]/60 rounded-lg">
                                  {(
                                    [
                                      { id: 'contain', label: '完整等比' },
                                      { id: 'cover', label: '裁切铺满' },
                                      { id: 'fill', label: '拉伸填满' },
                                    ] as const
                                  ).map((fit) => (
                                    <button
                                      key={fit.id}
                                      type="button"
                                      onClick={() =>
                                        updateBlock(selectedBlock.id, (b) => ({
                                          ...b,
                                          buttonImageFit: fit.id,
                                        }))
                                      }
                                      className={`py-1 text-[11px] rounded-md cursor-pointer ${
                                        (selectedBlock.buttonImageFit || 'contain') === fit.id
                                          ? 'bg-white text-[#0F172A] font-medium shadow-xs'
                                          : 'text-[#64748B]'
                                      }`}
                                    >
                                      {fit.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}

                  {/* Common Basic Style Controls (Radius, Padding, FontSize, Colors, Alignment) */}
                  <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                    <div className="text-xs font-semibold text-[#0F172A]">基础样式（纯自定义）</div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">圆角</label>
                        <input
                          type="number"
                          min={0}
                          max={40}
                          value={selectedBlock.style.borderRadius}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              style: { ...b.style, borderRadius: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">上下边距</label>
                        <input
                          type="number"
                          min={0}
                          max={64}
                          value={selectedBlock.style.paddingY}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              style: { ...b.style, paddingY: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">字号</label>
                        <input
                          type="number"
                          min={11}
                          max={42}
                          value={selectedBlock.style.fontSize}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              style: { ...b.style, fontSize: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded"
                        />
                      </div>
                    </div>

                    {selectedBlock.type !== 'action_button' && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">文字颜色</label>
                          <input
                            type="color"
                            value={selectedBlock.style.textColor || '#0F172A'}
                            onChange={(e) =>
                              updateBlock(selectedBlock.id, (b) => ({
                                ...b,
                                style: { ...b.style, textColor: e.target.value },
                              }))
                            }
                            className="w-full h-8 border border-[#E2E8F0] rounded-lg cursor-pointer"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">容器背景</label>
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={
                                selectedBlock.style.backgroundColor &&
                                selectedBlock.style.backgroundColor !== 'transparent'
                                  ? selectedBlock.style.backgroundColor
                                  : '#FFFFFF'
                              }
                              onChange={(e) =>
                                updateBlock(selectedBlock.id, (b) => ({
                                  ...b,
                                  style: { ...b.style, backgroundColor: e.target.value },
                                }))
                              }
                              className="flex-1 h-8 border border-[#E2E8F0] rounded-lg cursor-pointer"
                            />
                            {selectedBlock.style.backgroundColor !== 'transparent' && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(selectedBlock.id, (b) => ({
                                    ...b,
                                    style: { ...b.style, backgroundColor: 'transparent' },
                                  }))
                                }
                                className="px-1.5 py-1 text-[10px] text-[#64748B] hover:text-[#DC2626] border border-[#E2E8F0] rounded cursor-pointer"
                                title="设为透明"
                              >
                                透明
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                      {(['left', 'center', 'right'] as const).map((align) => (
                        <button
                          key={align}
                          type="button"
                          onClick={() =>
                            updateBlock(selectedBlock.id, (b) => ({
                              ...b,
                              style: { ...b.style, textAlign: align },
                            }))
                          }
                          className={`py-1 text-xs rounded-md cursor-pointer ${
                            selectedBlock.style.textAlign === align
                              ? 'bg-white text-[#0F172A] shadow-xs font-medium'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {align === 'left' ? '左对齐' : align === 'center' ? '居中' : '右对齐'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* Selected PageBlock — 交互行为 (Works for ANY block type) */
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      点击交互方式
                    </label>
                    <select
                      value={
                        !selectedBlock.interaction || selectedBlock.interaction.actionType === 'none'
                          ? 'none'
                          : 'trigger_flow'
                      }
                      onChange={(e) =>
                        updateBlock(selectedBlock.id, (b) => ({
                          ...b,
                          interaction: {
                            ...(b.interaction || { actionType: 'none' }),
                            actionType: e.target.value as ButtonActionType,
                            targetCanvasId:
                              e.target.value === 'none' ? undefined : b.interaction?.targetCanvasId,
                            triggerLabel:
                              b.interaction?.triggerLabel || `点击「${getBlockDefaultLabel(b)}」`,
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    >
                      <option value="none">无交互</option>
                      <option value="trigger_flow">触发流程（统一编排业务、唤起弹窗与跳转）</option>
                    </select>

                    {(selectedBlock.interaction?.actionType === 'open_overlay' ||
                      selectedBlock.interaction?.actionType === 'navigate_page') && (
                      <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg space-y-2">
                        <p className="text-[11px] text-[#92400E] leading-relaxed">
                          当前元素使用旧版直连
                          {selectedBlock.interaction.actionType === 'open_overlay'
                            ? '唤起弹窗'
                            : '跳转页面'}
                          配置。为避免与流程编排冲突，建议一键转为「流程绑定」。
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedBlock.interaction?.targetCanvasId) {
                              handleSyncElementFlowTransition(
                                selectedBlock.id,
                                selectedBlock.interaction?.triggerLabel ||
                                  getBlockDefaultLabel(selectedBlock),
                                selectedBlock.interaction.actionType === 'open_overlay'
                                  ? 'open_overlay'
                                  : 'navigate_page',
                                selectedBlock.interaction.targetCanvasId,
                                { kind: 'block', blockId: selectedBlock.id }
                              );
                            } else {
                              updateBlock(selectedBlock.id, (b) => ({
                                ...b,
                                interaction: {
                                  ...(b.interaction || { actionType: 'trigger_flow' }),
                                  actionType: 'trigger_flow',
                                  targetCanvasId: undefined,
                                },
                              }));
                            }
                          }}
                          className="w-full py-1.5 px-2.5 text-xs font-medium text-[#92400E] bg-white hover:bg-[#FEF3C7] border border-[#FCD34D] rounded-md cursor-pointer"
                        >
                          一键转为流程绑定
                        </button>
                      </div>
                    )}

                    {selectedBlock.interaction &&
                      selectedBlock.interaction.actionType !== 'none' && (
                        <div className="space-y-2.5">
                          <div>
                            <label className="block text-xs text-[#475569] mb-1">
                              触发点标识名称
                            </label>
                            <input
                              type="text"
                              value={selectedBlock.interaction.triggerLabel || ''}
                              onChange={(e) =>
                                updateBlock(selectedBlock.id, (b) => ({
                                  ...b,
                                  interaction: {
                                    ...(b.interaction || { actionType: 'trigger_flow' }),
                                    triggerLabel: e.target.value,
                                  },
                                }))
                              }
                              placeholder={`点击「${getBlockDefaultLabel(selectedBlock)}」`}
                              className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>

                          {renderFlowBindingCard(
                            selectedBlock.id,
                            selectedBlock.interaction?.triggerLabel ||
                              getBlockDefaultLabel(selectedBlock),
                            { kind: 'block', blockId: selectedBlock.id }
                          )}
                        </div>
                      )}
                  </div>

                  {/* Flow-driven UI state bindings */}
                  {(() => {
                    const drivers = findUiDriversForElement(selectedBlock.id);
                    return (
                      <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                        <div className="text-xs font-semibold text-[#0F172A]">
                          流程驱动的 UI 状态联动
                        </div>
                        {drivers.length === 0 ? (
                          <p className="text-[11px] text-[#64748B] leading-relaxed">
                            暂无流程节点修改此元素。可在「流程编排」中添加「更新元素状态/样式」组件，用上游数据动态修改该元素文案、显隐、配色或动效。
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {drivers.map((d) => (
                              <div
                                key={`${d.flowId}-${d.nodeId}`}
                                className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg"
                              >
                                <div className="text-xs font-medium text-[#0F172A]">
                                  {d.flowName} · {d.nodeTitle}
                                </div>
                                <div className="text-[11px] text-[#64748B] mt-0.5">{d.summary}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )
            ) : activeCanvas ? (
              inspectorTab === 'style' ? (
                /* Canvas-level Properties — 元素属性样式 */
                <div className="space-y-4">
                  <div className="text-xs text-[#64748B]">
                    无换肤预设，自由配置当前画板背景图与桌面端布局
                  </div>

                  <div>
                    <label className="block text-xs text-[#475569] mb-1">画板名称</label>
                    <input
                      type="text"
                      value={activeCanvas.name}
                      onChange={(e) =>
                        updateCanvas(activeCanvas.id, (c) => ({ ...c, name: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  {activeCanvas.kind === 'page' && (
                    <div>
                      <label className="block text-xs text-[#475569] mb-1.5">
                        PC 桌面端布局方式
                      </label>
                      <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                        {(
                          [
                            { id: 'centered', label: '居中定宽' },
                            { id: 'full', label: '宽屏通栏' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updateCanvas(activeCanvas.id, (c) => ({
                                ...c,
                                desktopLayout: opt.id,
                              }))
                            }
                            className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                              activeCanvas.desktopLayout === opt.id
                                ? 'bg-white text-[#0F172A] shadow-xs'
                                : 'text-[#64748B]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs text-[#475569] mb-1">页面底色</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={activeCanvas.backgroundColor}
                        onChange={(e) =>
                          updateCanvas(activeCanvas.id, (c) => ({
                            ...c,
                            backgroundColor: e.target.value,
                          }))
                        }
                        className="w-9 h-8 border border-[#E2E8F0] rounded cursor-pointer"
                      />
                      <input
                        type="text"
                        value={activeCanvas.backgroundColor}
                        onChange={(e) =>
                          updateCanvas(activeCanvas.id, (c) => ({
                            ...c,
                            backgroundColor: e.target.value,
                          }))
                        }
                        className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#475569] mb-1.5">自定义背景图</label>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        上传背景图
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleImageFileUpload(e, (url) =>
                              updateCanvas(activeCanvas.id, (c) => ({
                                ...c,
                                backgroundImageUrl: url,
                              }))
                            )
                          }
                        />
                      </label>
                      {activeCanvas.backgroundImageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            updateCanvas(activeCanvas.id, (c) => ({
                              ...c,
                              backgroundImageUrl: '',
                            }))
                          }
                          className="text-xs text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                        >
                          清除
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* Canvas-level Interaction Summary — 交互行为 */
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#0F172A]">当前画板交互元素总览</div>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    在画布中点击任意页面元素即可为其配置点击跳转、唤起弹窗或触发后端流程。
                  </p>
                  {(() => {
                    const interactiveItems: {
                      key: string;
                      blockId: string;
                      overlayId?: string;
                      name: string;
                      actionText: string;
                    }[] = [];
                    for (const b of activeCanvas.blocks) {
                      if (b.interaction && b.interaction.actionType !== 'none') {
                        interactiveItems.push({
                          key: b.id,
                          blockId: b.id,
                          name: getBlockDefaultLabel(b),
                          actionText:
                            b.interaction.actionType === 'trigger_flow'
                              ? '触发后端流程'
                              : b.interaction.actionType === 'navigate_page'
                              ? '跳转页面'
                              : '唤起弹窗/抽屉',
                        });
                      }
                      if (b.type === 'poster' && b.overlays) {
                        for (const ov of b.overlays) {
                          if (ov.kind !== 'live_badge' && ov.interaction.actionType !== 'none') {
                            interactiveItems.push({
                              key: ov.id,
                              blockId: b.id,
                              overlayId: ov.id,
                              name: ov.label || '海报热区',
                              actionText:
                                ov.interaction.actionType === 'trigger_flow'
                                  ? '触发后端流程'
                                  : ov.interaction.actionType === 'navigate_page'
                                  ? '跳转页面'
                                  : '唤起弹窗/抽屉',
                            });
                          }
                        }
                      }
                    }

                    if (interactiveItems.length === 0) {
                      return (
                        <div className="p-3 bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-lg text-[11px] text-[#64748B]">
                          当前画板尚未配置交互元素。请先选中一个画布元素后在此处配置。
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-1.5">
                        {interactiveItems.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onSelectBlock(item.blockId, item.overlayId || null)}
                            className="w-full p-2.5 text-left bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] hover:border-[#BFDBFE] rounded-lg transition-colors cursor-pointer"
                          >
                            <div className="text-xs font-medium text-[#0F172A] truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-[#2563EB] mt-0.5">
                              {item.actionText}
                            </div>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )
            ) : null}
          </div>
        </aside>
      </div>

      {/* Standardized Page Schema Modal (US-2.2) */}
      {schemaModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
          onClick={() => setSchemaModalOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                标准化页面描述 JSON Schema（MVVM 绑定视图）
              </h3>
              <button
                type="button"
                onClick={() => setSchemaModalOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-4 text-xs font-mono text-[#0F172A] bg-[#F8FAFC] max-h-[60vh] overflow-auto">
              {pageSchemaJson}
            </pre>
          </div>
        </div>
      )}
      {/* Visual Flow Node Picker Modal */}
      {flowPickerTarget && (
        <FlowNodePickerModal
          open
          draft={draft}
          elementId={flowPickerTarget.elementId}
          elementLabel={flowPickerTarget.label}
          onClose={() => setFlowPickerTarget(null)}
          onBindNode={(flowId, nodeId, openAfter) =>
            handleBindElementToFlowNode(flowPickerTarget, flowId, nodeId, openAfter)
          }
          onCreateNewFlow={() => {
            const target = flowPickerTarget;
            setFlowPickerTarget(null);
            onCreateNewFlowForElement(target.elementId, target.canvasId, target.label);
          }}
        />
      )}
    </div>
  );
};
