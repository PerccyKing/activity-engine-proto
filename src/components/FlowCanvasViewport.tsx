import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  Copy,
  Dices,
  ExternalLink,
  Filter,
  Flag,
  Gift,
  GitBranch,
  Link2,
  Maximize2,
  MessageSquare,
  MinusCircle,
  MousePointerClick,
  Paintbrush,
  PanelRight,
  Plus,
  Radio,
  Share2,
  Trash2,
  Trophy,
  Unlink,
  UserPlus,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ActionSubType,
  ActivityFlow,
  ConditionSubType,
  FlowEdge,
  FlowNode,
  FlowNodeCategory,
  TriggerSubType,
} from '../types/engine';

export interface FlowIlluminationState {
  active: boolean;
  litNodeIds: Set<string>;
  blockedNodeIds: Set<string>;
  litEdgeIds: Set<string>;
  currentNodeId: string | null;
  nodeBadges: Record<string, string>;
}

interface FlowCanvasViewportProps {
  flow: ActivityFlow;
  editable: boolean;
  selectionMode?: boolean;
  selectedNodeId?: string | null;
  boundNodeIds?: Set<string>;
  illumination?: FlowIlluminationState;
  onSelectNode?: (nodeId: string | null) => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onConnectNodes?: (sourceId: string, targetId: string, branch: 'default' | 'true' | 'false') => void;
  onDeleteEdge?: (edgeId: string) => void;
  onDeleteNode?: (nodeId: string) => void;
  onDuplicateNode?: (nodeId: string) => void;
  onDisconnectNode?: (nodeId: string) => void;
  onQuickAddNode?: (
    category: FlowNodeCategory,
    subType: TriggerSubType | ConditionSubType | ActionSubType,
    label: string,
    x: number,
    y: number
  ) => void;
  emptyHint?: string;
}

type ContextMenuState =
  | { kind: 'node'; nodeId: string; x: number; y: number }
  | { kind: 'edge'; edgeId: string; x: number; y: number }
  | { kind: 'canvas'; x: number; y: number; canvasX: number; canvasY: number }
  | null;

const NODE_W = 228;
const NODE_H = 88;

function getNodeIcon(node: FlowNode) {
  switch (node.subType) {
    case 'page_click':
      return <MousePointerClick className="w-3.5 h-3.5" />;
    case 'external_event':
      return <Radio className="w-3.5 h-3.5" />;
    case 'schedule':
      return <Clock className="w-3.5 h-3.5" />;
    case 'eligibility':
    case 'frequency_limit':
    case 'time_window':
    case 'asset_balance':
    case 'expression':
      return <Filter className="w-3.5 h-3.5" />;
    case 'register_activity':
      return <UserPlus className="w-3.5 h-3.5" />;
    case 'participate_activity':
      return <Flag className="w-3.5 h-3.5" />;
    case 'daily_checkin':
      return <CalendarCheck className="w-3.5 h-3.5" />;
    case 'join_team':
      return <Users className="w-3.5 h-3.5" />;
    case 'invite_assist':
      return <Share2 className="w-3.5 h-3.5" />;
    case 'show_toast':
      return <MessageSquare className="w-3.5 h-3.5" />;
    case 'update_ui_state':
      return <Paintbrush className="w-3.5 h-3.5" />;
    case 'grant_asset':
      return <Gift className="w-3.5 h-3.5" />;
    case 'deduct_asset':
      return <MinusCircle className="w-3.5 h-3.5" />;
    case 'lottery_draw':
      return <Dices className="w-3.5 h-3.5" />;
    case 'open_overlay':
    case 'navigate_page':
      return <PanelRight className="w-3.5 h-3.5" />;
    case 'update_leaderboard':
      return <Trophy className="w-3.5 h-3.5" />;
    case 'external_reward':
      return <ExternalLink className="w-3.5 h-3.5" />;
    default:
      return <Gift className="w-3.5 h-3.5" />;
  }
}

function getCategoryLabel(category: FlowNode['category']) {
  if (category === 'trigger') return '触发时机';
  if (category === 'condition') return '条件判定';
  return '执行组件';
}

function getCategoryAccent(category: FlowNode['category']) {
  if (category === 'trigger') return { text: 'text-[#2563EB]', bg: 'bg-[#EFF6FF]' };
  if (category === 'condition') return { text: 'text-[#D97706]', bg: 'bg-[#FFFBEB]' };
  return { text: 'text-[#0F766E]', bg: 'bg-[#F0FDFA]' };
}

export const FlowCanvasViewport: React.FC<FlowCanvasViewportProps> = ({
  flow,
  editable,
  selectionMode = false,
  selectedNodeId,
  boundNodeIds,
  illumination,
  onSelectNode,
  onMoveNode,
  onConnectNodes,
  onDeleteEdge,
  onDeleteNode,
  onDuplicateNode,
  onDisconnectNode,
  onQuickAddNode,
  emptyHint,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 32, y: 32 });
  const [panning, setPanning] = useState<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const [draggingNode, setDraggingNode] = useState<{
    nodeId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [connecting, setConnecting] = useState<{
    sourceId: string;
    branch: 'default' | 'true' | 'false';
    mode: 'drag' | 'click';
    startClientX: number;
    startClientY: number;
    cursorX: number;
    cursorY: number;
    hoverTargetId: string | null;
  } | null>(null);
  const connectingRef = useRef(connecting);
  connectingRef.current = connecting;
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoom((prev) => Math.max(0.45, Math.min(1.8, Number((prev * factor).toFixed(2)))));
    }
  };

  const handleFitScreen = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp || flow.nodes.length === 0) {
      setZoom(1);
      setPan({ x: 32, y: 32 });
      return;
    }
    const rect = vp.getBoundingClientRect();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of flow.nodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + NODE_W);
      maxY = Math.max(maxY, n.y + NODE_H);
    }
    const contentW = Math.max(240, maxX - minX + 96);
    const contentH = Math.max(160, maxY - minY + 96);
    const nextZoom = Math.max(
      0.5,
      Math.min(1.15, Math.min(rect.width / contentW, rect.height / contentH))
    );
    const offsetX = (rect.width - (maxX - minX) * nextZoom) / 2 - minX * nextZoom;
    const offsetY = (rect.height - (maxY - minY) * nextZoom) / 2 - minY * nextZoom;
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({ x: Math.round(offsetX), y: Math.round(offsetY) });
  }, [flow.nodes]);

  // Auto-fit when opening or switching flows in selection mode
  useEffect(() => {
    if (!selectionMode) return;
    const raf = window.requestAnimationFrame(() => handleFitScreen());
    return () => window.cancelAnimationFrame(raf);
  }, [selectionMode, flow.id, handleFitScreen]);

  // Clear stale selectedEdgeId when edge no longer exists
  useEffect(() => {
    if (selectedEdgeId && !flow.edges.some((e) => e.id === selectedEdgeId)) {
      setSelectedEdgeId(null);
    }
  }, [flow.edges, selectedEdgeId]);

  // Global keyboard shortcuts for editable flow canvas
  useEffect(() => {
    if (!editable) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = (e.target as HTMLElement | null) || (document.activeElement as HTMLElement | null);
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }

      if (e.key === 'Escape') {
        setConnecting(null);
        setContextMenu(null);
        setSelectedEdgeId(null);
        onSelectNode?.(null);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodeId) {
          e.preventDefault();
          onDeleteNode?.(selectedNodeId);
          setContextMenu(null);
        } else if (selectedEdgeId) {
          e.preventDefault();
          onDeleteEdge?.(selectedEdgeId);
          setSelectedEdgeId(null);
          setContextMenu(null);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (selectedNodeId) {
          e.preventDefault();
          onDuplicateNode?.(selectedNodeId);
          setContextMenu(null);
        }
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))));
          return;
        }
        if (e.key === '-') {
          e.preventDefault();
          setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))));
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          handleFitScreen();
          return;
        }
      }

      // Arrow-key precision nudge for selected node
      if (selectedNodeId && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const node = flow.nodes.find((n) => n.id === selectedNodeId);
        if (!node) return;
        e.preventDefault();
        const step = e.shiftKey ? 2 : 12;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        onMoveNode(node.id, Math.round(node.x + dx), Math.round(node.y + dy));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    editable,
    selectedNodeId,
    selectedEdgeId,
    flow.nodes,
    onDeleteNode,
    onDeleteEdge,
    onDuplicateNode,
    onSelectNode,
    onMoveNode,
    handleFitScreen,
  ]);

  const computeMenuPosition = (clientX: number, clientY: number, menuW = 212, menuH = 260) => {
    const vp = viewportRef.current;
    if (!vp) return { x: 16, y: 16 };
    const rect = vp.getBoundingClientRect();
    const rawX = clientX - rect.left;
    const rawY = clientY - rect.top;
    return {
      x: Math.max(8, Math.min(rawX, rect.width - menuW)),
      y: Math.max(8, Math.min(rawY, rect.height - menuH)),
    };
  };

  const handleCanvasContextMenu = (e: React.MouseEvent) => {
    if (!editable) return;
    if ((e.target as HTMLElement).closest('[data-flow-node="true"]')) return;
    if ((e.target as HTMLElement).closest('[data-flow-control="true"]')) return;
    if ((e.target as HTMLElement).closest('[data-flow-edge="true"]')) return;
    e.preventDefault();
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const pos = computeMenuPosition(e.clientX, e.clientY, 216, 320);
    const canvasX = Math.round((e.clientX - rect.left - pan.x) / zoom);
    const canvasY = Math.round((e.clientY - rect.top - pan.y) / zoom);
    setContextMenu({ kind: 'canvas', x: pos.x, y: pos.y, canvasX, canvasY });
  };

  const handleNodeContextMenu = (e: React.MouseEvent, node: FlowNode) => {
    if (!editable) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedEdgeId(null);
    onSelectNode?.(node.id);
    const pos = computeMenuPosition(e.clientX, e.clientY, 212, 220);
    setContextMenu({ kind: 'node', nodeId: node.id, x: pos.x, y: pos.y });
  };

  const handleEdgeContextMenu = (e: React.MouseEvent, edge: FlowEdge) => {
    if (!editable) return;
    e.preventDefault();
    e.stopPropagation();
    onSelectNode?.(null);
    setSelectedEdgeId(edge.id);
    const pos = computeMenuPosition(e.clientX, e.clientY, 180, 80);
    setContextMenu({ kind: 'edge', edgeId: edge.id, x: pos.x, y: pos.y });
  };

  const getSourcePortPos = useCallback((node: FlowNode, branch: 'default' | 'true' | 'false') => {
    const sx = node.x + NODE_W;
    let sy = node.y + NODE_H / 2;
    if (node.category === 'condition' || node.category === 'action') {
      if (branch === 'true' || (node.category === 'action' && branch === 'default')) {
        sy = node.y + NODE_H * 0.32;
      } else if (branch === 'false') {
        sy = node.y + NODE_H * 0.72;
      }
    }
    return { sx, sy };
  }, []);

  const findTargetNodeAt = useCallback(
    (canvasX: number, canvasY: number, sourceId: string): FlowNode | null => {
      for (let i = flow.nodes.length - 1; i >= 0; i--) {
        const n = flow.nodes[i];
        if (n.id === sourceId || n.category === 'trigger') continue;
        if (
          canvasX >= n.x - 20 &&
          canvasX <= n.x + NODE_W + 12 &&
          canvasY >= n.y - 14 &&
          canvasY <= n.y + NODE_H + 20
        ) {
          return n;
        }
      }
      return null;
    },
    [flow.nodes]
  );

  const clientToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const vp = viewportRef.current;
      if (!vp) return { x: 0, y: 0 };
      const rect = vp.getBoundingClientRect();
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom]
  );

  const startConnectingFromPort = (
    e: React.PointerEvent,
    node: FlowNode,
    branch: 'default' | 'true' | 'false'
  ) => {
    if (!editable || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setContextMenu(null);
    setSelectedEdgeId(null);
    const pt = clientToCanvas(e.clientX, e.clientY);
    setConnecting({
      sourceId: node.id,
      branch,
      mode: 'drag',
      startClientX: e.clientX,
      startClientY: e.clientY,
      cursorX: pt.x,
      cursorY: pt.y,
      hoverTargetId: null,
    });
  };

  const startConnectingClickMode = (node: FlowNode, branch: 'default' | 'true' | 'false') => {
    if (!editable) return;
    const { sx, sy } = getSourcePortPos(node, branch);
    setConnecting({
      sourceId: node.id,
      branch,
      mode: 'click',
      startClientX: 0,
      startClientY: 0,
      cursorX: sx + 48,
      cursorY: sy,
      hoverTargetId: null,
    });
  };

  const isConnecting = Boolean(connecting);

  // Track pointer globally while wiring (supports both drag-to-connect and click-to-connect)
  useEffect(() => {
    if (!isConnecting || !editable) return;

    const handleWinMove = (e: PointerEvent) => {
      const cur = connectingRef.current;
      if (!cur) return;
      const pt = clientToCanvas(e.clientX, e.clientY);
      const target = findTargetNodeAt(pt.x, pt.y, cur.sourceId);
      setConnecting((prev) =>
        prev
          ? {
              ...prev,
              cursorX: pt.x,
              cursorY: pt.y,
              hoverTargetId: target?.id || null,
            }
          : null
      );
    };

    const handleWinUp = (e: PointerEvent) => {
      const cur = connectingRef.current;
      if (!cur || cur.mode !== 'drag') return;
      const pt = clientToCanvas(e.clientX, e.clientY);
      const target = findTargetNodeAt(pt.x, pt.y, cur.sourceId);
      if (target) {
        onConnectNodes?.(cur.sourceId, target.id, cur.branch);
        setConnecting(null);
        return;
      }
      const movedDist = Math.hypot(
        e.clientX - cur.startClientX,
        e.clientY - cur.startClientY
      );
      if (movedDist < 8) {
        // User clicked the port without dragging -> stay in click-to-connect mode
        setConnecting((prev) => (prev ? { ...prev, mode: 'click' } : null));
      } else {
        // User dragged into empty space -> cancel
        setConnecting(null);
      }
    };

    window.addEventListener('pointermove', handleWinMove);
    window.addEventListener('pointerup', handleWinUp);
    return () => {
      window.removeEventListener('pointermove', handleWinMove);
      window.removeEventListener('pointerup', handleWinUp);
    };
  }, [isConnecting, editable, clientToCanvas, findTargetNodeAt, onConnectNodes]);

  const handleBgPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-flow-control="true"]')) return;
    setContextMenu(null);
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-flow-node="true"]')) return;
    if ((e.target as HTMLElement).closest('[data-flow-edge="true"]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setConnecting(null);
    setSelectedEdgeId(null);
    onSelectNode?.(null);
    setPanning({
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    });
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: FlowNode) => {
    if ((e.target as HTMLElement).closest('[data-port="true"]')) return;
    if (e.button !== 0) return;
    e.stopPropagation();
    setContextMenu(null);
    setSelectedEdgeId(null);
    if (connecting && editable) {
      if (connecting.sourceId !== node.id && node.category !== 'trigger') {
        onConnectNodes?.(connecting.sourceId, node.id, connecting.branch);
        setConnecting(null);
      } else if (connecting.sourceId === node.id) {
        setConnecting(null);
      }
      return;
    }
    if (selectionMode && !editable) {
      onSelectNode?.(node.id);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelectNode?.(node.id);
    setDraggingNode({
      nodeId: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (draggingNode) {
      const dx = (e.clientX - draggingNode.startX) / zoom;
      const dy = (e.clientY - draggingNode.startY) / zoom;
      onMoveNode(
        draggingNode.nodeId,
        Math.round(draggingNode.origX + dx),
        Math.round(draggingNode.origY + dy)
      );
      return;
    }
    if (panning) {
      setPan({
        x: Math.round(panning.origPanX + (e.clientX - panning.startX)),
        y: Math.round(panning.origPanY + (e.clientY - panning.startY)),
      });
    }
  };

  const handlePointerUp = () => {
    setDraggingNode(null);
    setPanning(null);
  };

  const getPortCoordinates = (edge: FlowEdge) => {
    const src = flow.nodes.find((n) => n.id === edge.source);
    const tgt = flow.nodes.find((n) => n.id === edge.target);
    if (!src || !tgt) return null;

    const { sx, sy } = getSourcePortPos(src, edge.branch);
    const tx = tgt.x;
    const ty = tgt.y + NODE_H / 2;
    return { sx, sy, tx, ty };
  };

  const canvasSvgSize = useMemo(() => {
    let maxX = 2400;
    let maxY = 1600;
    for (const n of flow.nodes) {
      maxX = Math.max(maxX, n.x + NODE_W + 400);
      maxY = Math.max(maxY, n.y + NODE_H + 400);
    }
    return { width: maxX, height: maxY };
  }, [flow.nodes]);

  const contextNode = useMemo(
    () => (contextMenu?.kind === 'node' ? flow.nodes.find((n) => n.id === contextMenu.nodeId) || null : null),
    [contextMenu, flow.nodes]
  );

  const contextNodeEdgeCount = useMemo(() => {
    if (!contextNode) return 0;
    return flow.edges.filter((e) => e.source === contextNode.id || e.target === contextNode.id).length;
  }, [contextNode, flow.edges]);

  return (
    <div
      ref={viewportRef}
      onWheel={handleWheel}
      onPointerDown={handleBgPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onContextMenu={handleCanvasContextMenu}
      className="relative w-full h-full overflow-hidden ae-dot-grid select-none cursor-grab active:cursor-grabbing"
    >
      {/* Connection Prompt Banner */}
      {connecting && editable && (() => {
        const srcNode = flow.nodes.find((n) => n.id === connecting.sourceId);
        const isActionSrc = srcNode?.category === 'action';
        const branchText =
          connecting.branch === 'true'
            ? isActionSrc
              ? '成功分支'
              : '满足分支'
            : connecting.branch === 'false'
            ? isActionSrc
              ? '失败分支'
              : '不满足分支'
            : '默认出口';
        return (
          <div
            data-flow-control="true"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 bg-[#0F172A] text-white text-xs rounded-lg shadow-md"
          >
            <span>
              正在连线（{branchText}）：
              {connecting.mode === 'drag'
                ? '拖拽至目标节点松开完成连接'
                : '点击目标节点或左侧圆点完成连接（Esc 取消）'}
            </span>
            <button
              type="button"
              onClick={() => setConnecting(null)}
              className="text-[#94A3B8] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Zoom & Fit Controls */}
      <div
        data-flow-control="true"
        className="absolute bottom-3 right-3 z-30 flex items-center gap-1 bg-white border border-[#E2E8F0] rounded-lg p-1 shadow-xs"
      >
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
          title="缩小"
          className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="px-1.5 text-[11px] font-mono text-[#475569] ae-tabular min-w-[42px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))))}
          title="放大"
          className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-[#E2E8F0] mx-0.5" />
        <button
          type="button"
          onClick={handleFitScreen}
          title="一键适应屏幕"
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
          适应
        </button>
      </div>

      {/* Empty Canvas State */}
      {flow.nodes.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-6">
          <div className="max-w-sm text-center bg-white/90 border border-dashed border-[#CBD5E1] rounded-xl p-6">
            <p className="text-sm font-medium text-[#0F172A]">空白流程画布</p>
            <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
              {emptyHint ||
                '从左侧组件库点击添加「触发时机」、「条件判定」和「执行组件」，拖拽摆放位置并连接端口即可编排玩法逻辑。'}
            </p>
          </div>
        </div>
      )}

      {/* Transformed Graph Stage */}
      <div
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
        className="absolute top-0 left-0"
      >
        {/* SVG Bezier Edges */}
        <svg
          width={canvasSvgSize.width}
          height={canvasSvgSize.height}
          className="overflow-visible pointer-events-none"
        >
          <defs>
            <marker
              id="ae-flow-arrow-default"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
            </marker>
            <marker
              id="ae-flow-arrow-lit"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
            </marker>
            <marker
              id="ae-flow-arrow-true"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#16A34A" />
            </marker>
            <marker
              id="ae-flow-arrow-false"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
            </marker>
          </defs>

          {flow.edges.map((edge) => {
            const coords = getPortCoordinates(edge);
            if (!coords) return null;
            const srcNode = flow.nodes.find((n) => n.id === edge.source);
            const isActionSrc = srcNode?.category === 'action';
            const { sx, sy, tx, ty } = coords;
            const dx = Math.max(56, Math.abs(tx - sx) * 0.48);
            const pathD = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;
            const midX = (sx + tx) / 2;
            const midY = (sy + ty) / 2;

            const isIllumActive = Boolean(illumination?.active);
            const isLit = illumination?.litEdgeIds.has(edge.id);
            const isDimmed = isIllumActive && !isLit;
            const isHovered = hoveredEdgeId === edge.id;
            const isEdgeSelected = editable && selectedEdgeId === edge.id;
            const effectiveBranch =
              isActionSrc && edge.branch === 'default' ? 'true' : edge.branch;

            let stroke = '#94A3B8';
            let marker = 'url(#ae-flow-arrow-default)';
            if (isLit) {
              stroke = effectiveBranch === 'false' ? '#DC2626' : '#2563EB';
              marker =
                effectiveBranch === 'false'
                  ? 'url(#ae-flow-arrow-false)'
                  : 'url(#ae-flow-arrow-lit)';
            } else if (isEdgeSelected) {
              stroke = '#2563EB';
              marker = 'url(#ae-flow-arrow-lit)';
            } else if (effectiveBranch === 'true') {
              stroke = '#16A34A';
              marker = 'url(#ae-flow-arrow-true)';
            } else if (effectiveBranch === 'false') {
              stroke = '#DC2626';
              marker = 'url(#ae-flow-arrow-false)';
            }

            const showBranchBadge = effectiveBranch !== 'default';
            const branchBadgeText = isActionSrc
              ? effectiveBranch === 'false'
                ? '失败'
                : '成功'
              : effectiveBranch === 'true'
              ? '满足'
              : '不满足';

            return (
              <g
                key={edge.id}
                data-flow-edge="true"
                style={{ opacity: isDimmed ? 0.25 : 1 }}
                className="pointer-events-auto transition-opacity cursor-pointer"
                onMouseEnter={() => setHoveredEdgeId(edge.id)}
                onMouseLeave={() => setHoveredEdgeId(null)}
                onClick={(e) => {
                  if (!editable) return;
                  e.stopPropagation();
                  setContextMenu(null);
                  onSelectNode?.(null);
                  setSelectedEdgeId(edge.id);
                }}
                onContextMenu={(e) => handleEdgeContextMenu(e, edge)}
              >
                <path d={pathD} fill="none" stroke="transparent" strokeWidth={16} />
                <path
                  d={pathD}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isLit || isEdgeSelected ? 2.8 : isHovered ? 2.4 : 1.75}
                  markerEnd={marker}
                  className={isLit ? 'ae-edge-active' : ''}
                />
                {(showBranchBadge || (editable && (isHovered || isEdgeSelected))) && (
                  <foreignObject x={midX - 38} y={midY - 12} width={76} height={24}>
                    <div className="flex items-center justify-center gap-1">
                      {showBranchBadge && (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-medium bg-white border rounded ${
                            effectiveBranch === 'true'
                              ? 'border-[#BBF7D0] text-[#16A34A]'
                              : 'border-[#FECACA] text-[#DC2626]'
                          }`}
                        >
                          {branchBadgeText}
                        </span>
                      )}
                      {editable && (isHovered || isEdgeSelected) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteEdge?.(edge.id);
                            if (selectedEdgeId === edge.id) setSelectedEdgeId(null);
                          }}
                          title="删除连线 (Del)"
                          className="w-4 h-4 rounded-full bg-[#DC2626] text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  </foreignObject>
                )}
              </g>
            );
          })}

          {/* Live Wiring Preview Path */}
          {connecting && editable && (() => {
            const srcNode = flow.nodes.find((n) => n.id === connecting.sourceId);
            if (!srcNode) return null;
            const { sx, sy } = getSourcePortPos(srcNode, connecting.branch);
            const hoverNode = connecting.hoverTargetId
              ? flow.nodes.find((n) => n.id === connecting.hoverTargetId)
              : null;
            const tx = hoverNode ? hoverNode.x : connecting.cursorX;
            const ty = hoverNode ? hoverNode.y + NODE_H / 2 : connecting.cursorY;
            const dx = Math.max(48, Math.abs(tx - sx) * 0.45);
            const pathD = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;
            const wireColor =
              connecting.branch === 'true'
                ? '#16A34A'
                : connecting.branch === 'false'
                ? '#DC2626'
                : '#2563EB';
            const wireMarker =
              connecting.branch === 'true'
                ? 'url(#ae-flow-arrow-true)'
                : connecting.branch === 'false'
                ? 'url(#ae-flow-arrow-false)'
                : 'url(#ae-flow-arrow-lit)';
            return (
              <g className="pointer-events-none">
                <path
                  d={pathD}
                  fill="none"
                  stroke={wireColor}
                  strokeWidth={2.2}
                  strokeDasharray="6 4"
                  markerEnd={wireMarker}
                />
                <circle cx={tx} cy={ty} r={hoverNode ? 5 : 3.5} fill={wireColor} />
              </g>
            );
          })()}
        </svg>

        {/* Draggable Nodes */}
        {flow.nodes.map((node) => {
          const accent = getCategoryAccent(node.category);
          const isSelected = selectedNodeId === node.id;
          const isIllumActive = Boolean(illumination?.active);
          const isLit = illumination?.litNodeIds.has(node.id);
          const isBlocked = illumination?.blockedNodeIds.has(node.id);
          const isCurrent = illumination?.currentNodeId === node.id;
          const isDimmed = isIllumActive && !isLit && !isBlocked;
          const badgeText = illumination?.nodeBadges[node.id];

          const isValidConnectTarget =
            Boolean(connecting && editable && connecting.sourceId !== node.id && node.category !== 'trigger');
          const isHoveredConnectTarget = Boolean(connecting && connecting.hoverTargetId === node.id);

          const isBoundHere = Boolean(boundNodeIds?.has(node.id));
          let borderClass = 'border-[#E2E8F0] hover:border-[#94A3B8]';
          if (isHoveredConnectTarget) {
            borderClass = 'border-[#2563EB] ring-4 ring-[#2563EB]/25 bg-[#EFF6FF]/30';
          } else if (isCurrent) {
            borderClass = 'border-[#2563EB] ring-4 ring-[#2563EB]/20';
          } else if (isBlocked) {
            borderClass = 'border-[#DC2626] ring-2 ring-[#DC2626]/20';
          } else if (isLit) {
            borderClass = 'border-[#16A34A] ring-2 ring-[#16A34A]/20';
          } else if (isSelected && (editable || selectionMode)) {
            borderClass = 'border-[#2563EB] ring-2 ring-[#2563EB]/25 bg-[#EFF6FF]/20';
          } else if (isBoundHere) {
            borderClass = 'border-[#16A34A] ring-1 ring-[#16A34A]/20';
          } else if (isValidConnectTarget) {
            borderClass = 'border-[#93C5FD] border-dashed hover:border-[#2563EB]';
          }

          return (
            <div
              key={node.id}
              data-flow-node="true"
              onPointerDown={(e) => handleNodePointerDown(e, node)}
              onContextMenu={(e) => handleNodeContextMenu(e, node)}
              style={{
                left: node.x,
                top: node.y,
                width: NODE_W,
                minHeight: NODE_H,
                opacity: isDimmed ? 0.35 : 1,
              }}
              className={`absolute bg-white rounded-xl border p-3 shadow-xs transition-all ${
                connecting && isValidConnectTarget
                  ? 'cursor-crosshair'
                  : selectionMode
                  ? 'cursor-pointer hover:border-[#2563EB]'
                  : 'cursor-grab active:cursor-grabbing'
              } ${borderClass}`}
            >
              {isBoundHere && selectionMode && (
                <span className="absolute -top-2.5 right-2.5 px-1.5 py-0.5 text-[10px] font-medium bg-[#16A34A] text-white rounded">
                  当前已绑
                </span>
              )}
              {/* Input Port (not on Trigger) */}
              {node.category !== 'trigger' && (
                <button
                  type="button"
                  data-port="true"
                  title="连线输入端口"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (connecting && editable && connecting.sourceId !== node.id) {
                      e.preventDefault();
                      onConnectNodes?.(connecting.sourceId, node.id, connecting.branch);
                      setConnecting(null);
                    }
                  }}
                  className={`absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 transition-transform before:content-[''] before:absolute before:-inset-2 ${
                    isHoveredConnectTarget
                      ? 'border-[#2563EB] bg-[#2563EB] scale-125 cursor-crosshair'
                      : isValidConnectTarget
                      ? 'border-[#2563EB] bg-white scale-110 cursor-crosshair'
                      : 'border-[#94A3B8] bg-white'
                  }`}
                />
              )}

              {/* Header */}
              <div className="flex items-center justify-between gap-2 mb-1">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${accent.text}`}
                >
                  <span className={`p-1 rounded ${accent.bg}`}>{getNodeIcon(node)}</span>
                  {getCategoryLabel(node.category)}
                </span>
                {isLit && !isBlocked && (
                  <span className="text-[10px] font-semibold text-[#16A34A]">已命中</span>
                )}
                {isBlocked && (
                  <span className="text-[10px] font-semibold text-[#DC2626]">未满足/拦截</span>
                )}
              </div>

              <div className="text-xs font-semibold text-[#0F172A] truncate pr-6">{node.title}</div>

              <div className="text-[11px] text-[#64748B] truncate mt-1 pr-6">
                {badgeText || getNodeSummary(node)}
              </div>

              {(node.config.preconditions?.length || 0) > 0 && (
                <div className="mt-1.5 text-[10px] text-[#2563EB] font-medium truncate pr-6">
                  前置条件 · {node.config.preconditions?.length} 项
                </div>
              )}

              {/* Output Ports */}
              {node.category === 'condition' || node.category === 'action' ? (
                <>
                  <span className="pointer-events-none absolute right-2.5 top-[32%] -translate-y-1/2 text-[9px] font-medium text-[#16A34A]">
                    {node.category === 'action' ? '成功' : '满足'}
                  </span>
                  <button
                    type="button"
                    data-port="true"
                    title={
                      node.category === 'action'
                        ? '拖拽或点击从「执行成功」分支连线'
                        : '拖拽或点击从「满足」分支连线'
                    }
                    onPointerDown={(e) => startConnectingFromPort(e, node, 'true')}
                    className={`absolute -right-2 top-[32%] -translate-y-1/2 w-4 h-4 rounded-full border-2 border-[#16A34A] bg-white hover:bg-[#16A34A] hover:scale-125 transition-all before:content-[''] before:absolute before:-inset-2 ${
                      editable ? 'cursor-crosshair' : 'pointer-events-none'
                    }`}
                  />
                  <span className="pointer-events-none absolute right-2.5 top-[72%] -translate-y-1/2 text-[9px] font-medium text-[#DC2626]">
                    {node.category === 'action' ? '失败' : '不满足'}
                  </span>
                  <button
                    type="button"
                    data-port="true"
                    title={
                      node.category === 'action'
                        ? '拖拽或点击从「执行失败」分支连线'
                        : '拖拽或点击从「不满足」分支连线'
                    }
                    onPointerDown={(e) => startConnectingFromPort(e, node, 'false')}
                    className={`absolute -right-2 top-[72%] -translate-y-1/2 w-4 h-4 rounded-full border-2 border-[#DC2626] bg-white hover:bg-[#DC2626] hover:scale-125 transition-all before:content-[''] before:absolute before:-inset-2 ${
                      editable ? 'cursor-crosshair' : 'pointer-events-none'
                    }`}
                  />
                </>
              ) : (
                <button
                  type="button"
                  data-port="true"
                  title="拖拽或点击连接下游组件"
                  onPointerDown={(e) => startConnectingFromPort(e, node, 'default')}
                  className={`absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-[#2563EB] bg-white hover:bg-[#2563EB] hover:scale-125 transition-all before:content-[''] before:absolute before:-inset-2 ${
                    editable ? 'cursor-crosshair' : 'pointer-events-none'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Right-Click Context Menu */}
      {editable && contextMenu && (
        <div
          data-flow-control="true"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onContextMenu={(e) => e.preventDefault()}
          className="absolute z-40 min-w-[204px] bg-white border border-[#E2E8F0] rounded-lg shadow-lg py-1.5 text-xs text-[#0F172A]"
        >
          {contextMenu.kind === 'node' && contextNode && (
            <>
              <div className="px-3 py-1 text-[11px] font-semibold text-[#64748B] truncate border-b border-[#F1F5F9] mb-1">
                {contextNode.title}
              </div>

              {contextNode.category === 'condition' || contextNode.category === 'action' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      startConnectingClickMode(contextNode, 'true');
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F8FAFC] text-left cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 text-[#16A34A]">
                      <GitBranch className="w-3.5 h-3.5" />
                      {contextNode.category === 'action'
                        ? '从「执行成功」分支连线'
                        : '从「满足」分支连线'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      startConnectingClickMode(contextNode, 'false');
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F8FAFC] text-left cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 text-[#DC2626]">
                      <GitBranch className="w-3.5 h-3.5" />
                      {contextNode.category === 'action'
                        ? '从「执行失败」分支连线'
                        : '从「不满足」分支连线'}
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    startConnectingClickMode(contextNode, 'default');
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F8FAFC] text-left cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Link2 className="w-3.5 h-3.5 text-[#2563EB]" />
                    连接下游节点
                  </span>
                </button>
              )}

              <div className="my-1 border-t border-[#F1F5F9]" />

              <button
                type="button"
                onClick={() => {
                  onDuplicateNode?.(contextNode.id);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F8FAFC] text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Copy className="w-3.5 h-3.5 text-[#475569]" />
                  复制节点
                </span>
                <span className="font-mono text-[10px] text-[#94A3B8]">Ctrl+D</span>
              </button>

              <button
                type="button"
                disabled={contextNodeEdgeCount === 0}
                onClick={() => {
                  onDisconnectNode?.(contextNode.id);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Unlink className="w-3.5 h-3.5 text-[#475569]" />
                  断开关联连线（{contextNodeEdgeCount}）
                </span>
              </button>

              <div className="my-1 border-t border-[#F1F5F9]" />

              <button
                type="button"
                onClick={() => {
                  onDeleteNode?.(contextNode.id);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between text-[#DC2626] hover:bg-[#FEF2F2] text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5" />
                  删除节点
                </span>
                <span className="font-mono text-[10px] text-[#DC2626]/70">Del</span>
              </button>
            </>
          )}

          {contextMenu.kind === 'edge' && (
            <button
              type="button"
              onClick={() => {
                onDeleteEdge?.(contextMenu.edgeId);
                if (selectedEdgeId === contextMenu.edgeId) setSelectedEdgeId(null);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 flex items-center justify-between text-[#DC2626] hover:bg-[#FEF2F2] text-left cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Trash2 className="w-3.5 h-3.5" />
                删除连线
              </span>
              <span className="font-mono text-[10px] text-[#DC2626]/70">Del</span>
            </button>
          )}

          {contextMenu.kind === 'canvas' && (
            <>
              <div className="px-3 py-1 text-[11px] font-semibold text-[#64748B] border-b border-[#F1F5F9] mb-1">
                在此处快速添加组件
              </div>
              {(
                [
                  { cat: 'action', sub: 'register_activity', label: '报名活动' },
                  { cat: 'action', sub: 'participate_activity', label: '参与活动' },
                  { cat: 'action', sub: 'daily_checkin', label: '每日签到' },
                  { cat: 'action', sub: 'grant_asset', label: '发放资产' },
                  { cat: 'action', sub: 'lottery_draw', label: '抽奖开奖 / 瓜分' },
                  { cat: 'condition', sub: 'eligibility', label: '资格门槛判定' },
                  { cat: 'action', sub: 'update_ui_state', label: '更新页面 UI / 样式' },
                  { cat: 'action', sub: 'show_toast', label: '弹出轻提示' },
                ] as const
              ).map((item) => (
                <button
                  key={item.sub}
                  type="button"
                  onClick={() => {
                    onQuickAddNode?.(
                      item.cat,
                      item.sub,
                      item.label,
                      Math.max(0, contextMenu.canvasX - Math.round(NODE_W / 2)),
                      Math.max(0, contextMenu.canvasY - Math.round(NODE_H / 2))
                    );
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[#F8FAFC] text-left cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>{item.label}</span>
                </button>
              ))}

              <div className="my-1 border-t border-[#F1F5F9]" />

              <button
                type="button"
                onClick={() => {
                  handleFitScreen();
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between hover:bg-[#F8FAFC] text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Maximize2 className="w-3.5 h-3.5 text-[#475569]" />
                  适应屏幕显示
                </span>
                <span className="font-mono text-[10px] text-[#94A3B8]">Ctrl+0</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

function getNodeSummary(node: FlowNode): string {
  const c = node.config;
  switch (node.subType) {
    case 'page_click':
      return c.triggerElementId ? '已绑定页面元素点击信号' : '请选择触发按钮/热区';
    case 'external_event':
      return c.eventType ? `事件：${c.eventType}` : '配置外部事件类型与过滤表达式';
    case 'schedule':
      return c.scheduleLabel || c.scheduleCron || '配置定时开奖/执行时间';
    case 'eligibility':
      return c.requireRegistered !== false ? '要求用户已报名' : '仅限未报名新用户';
    case 'frequency_limit':
      return `${c.limitScope === 'total' ? '总计' : '每日'}限 ${c.maxCount ?? 1} 次`;
    case 'time_window':
      return '校验当前处于活动有效时段';
    case 'asset_balance':
      return `${c.metricField === 'total_earned' ? '累计获得' : '可用余额'} ${c.operator || '>='} ${c.threshold ?? 1}`;
    case 'expression':
      if (c.conditionRules && c.conditionRules.length > 0) {
        return `已配置 ${c.conditionRules.length} 条${c.conditionLogic === 'any' ? '（任一满足）' : '（全部满足）'}规则`;
      }
      return c.expression ? '已配置自定义条件规则' : '请添加流程数据判定条件';
    case 'register_activity':
      return c.bonusAssetId
        ? `登记报名并附赠 +${c.bonusAmount ?? 1}`
        : c.preventDuplicateRegister !== false
        ? '登记报名（防重复报名）'
        : '登记用户报名状态';
    case 'participate_activity':
      return c.participateTag
        ? `记录参与 · ${c.participateTag}`
        : c.autoRegisterOnParticipate
        ? '参与活动（未报名自动报名）'
        : '记录用户参与活动并累加次数';
    case 'daily_checkin':
      return c.bonusAssetId ? `每日签到并奖励 +${c.bonusAmount ?? 1}` : '校验今日未签并累加连签天数';
    case 'join_team':
      return `加入队伍「${c.targetTeamName || '逐光队'}」`;
    case 'invite_assist':
      return `记录好友助力（上限 ${c.assistMaxCount ?? 5} 次）`;
    case 'show_toast':
      return c.toastText ? `提示：${c.toastText}` : '向页面弹出轻提示文案';
    case 'update_ui_state': {
      const parts: string[] = [];
      if (c.uiVisibility === 'show') parts.push('显示');
      else if (c.uiVisibility === 'hide') parts.push('隐藏');
      if (c.uiDisabled === 'disable') parts.push('禁用');
      else if (c.uiDisabled === 'enable') parts.push('启用');
      if (c.uiTextTemplate) parts.push(`改文案`);
      if (c.uiBgColor || c.uiTextColor || c.uiBorderColor) parts.push('改样式');
      if (c.uiAnimation && c.uiAnimation !== 'none') parts.push('动效');
      return c.uiTargetElementId
        ? parts.length > 0
          ? `驱动 UI：${parts.join(' · ')}`
          : '已选定页面元素，请配置状态/样式'
        : '选择页面元素并用节点数据驱动样式';
    }
    case 'grant_asset':
      return c.assetId ? `发放 +${c.amount ?? 1}` : '选择或就地新建发放资产';
    case 'deduct_asset':
      return c.assetId ? `扣减 -${c.amount ?? 1}` : '选择要扣减的资产';
    case 'lottery_draw':
      return c.lotteryMode === 'team_pool_split'
        ? `队伍瓜分（${c.splitStrategy === 'random_lucky' ? '拼手气' : '平分'}）`
        : `加权抽签 · ${(c.weightRules || []).length} 条权重规则`;
    case 'open_overlay':
      return c.targetCanvasId ? '唤起指定弹窗/抽屉' : '选择目标弹窗或抽屉';
    case 'navigate_page':
      return c.targetCanvasId ? '跳转至目标页面' : '选择目标页面';
    case 'update_leaderboard':
      return '同步用户分值至 ZSet 排行榜';
    case 'external_reward':
      return '通过 SPI 幂等发放外部权益';
    default:
      return '';
  }
}
