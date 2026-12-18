import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Layers,
  PanelRight,
  Plus,
  SquareStack,
} from 'lucide-react';
import { ActivityCanvas, ActivityDraft, CanvasKind } from '../types/engine';
import { collectCanvasFlowLinks } from '../utils/storage';

interface PageTopologyViewProps {
  draft: ActivityDraft;
  onUpdateCanvasPosition: (canvasId: string, pos: { x: number; y: number }) => void;
  onAddCanvas: (kind: CanvasKind) => void;
  onSelectCanvasAndElement: (canvasId: string, blockId?: string, overlayId?: string) => void;
}

interface TopologyEdge {
  id: string;
  sourceCanvasId: string;
  targetCanvasId: string;
  blockId?: string;
  overlayId?: string;
  label: string;
  kind: 'navigate' | 'overlay';
}

const CARD_W = 240;
const CARD_H = 148;

export const PageTopologyView: React.FC<PageTopologyViewProps> = ({
  draft,
  onUpdateCanvasPosition,
  onAddCanvas,
  onSelectCanvasAndElement,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<{
    canvasId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);

  // Extract all navigation & modal/drawer open connections (both flow-bound and legacy direct)
  const edges = useMemo<TopologyEdge[]>(() => {
    return collectCanvasFlowLinks(draft).map((link) => ({
      id: link.id,
      sourceCanvasId: link.sourceCanvasId,
      targetCanvasId: link.targetCanvasId,
      blockId: link.sourceBlockId,
      overlayId: link.sourceOverlayId,
      label: link.viaFlow
        ? `${link.sourceLabel.slice(0, 10)} · 流程「${(link.flowName || '').slice(0, 10)}」`
        : link.sourceLabel.slice(0, 14),
      kind: link.kind,
    }));
  }, [draft]);

  const handlePointerDown = (e: React.PointerEvent, canvas: ActivityCanvas) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging({
      canvasId: canvas.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: canvas.topologyPos.x,
      origY: canvas.topologyPos.y,
      moved: false,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - dragging.startX;
    const dy = e.clientY - dragging.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragging.moved = true;
    }
    onUpdateCanvasPosition(dragging.canvasId, {
      x: Math.max(24, Math.round(dragging.origX + dx)),
      y: Math.max(24, Math.round(dragging.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const boardBounds = useMemo(() => {
    let maxX = 1100;
    let maxY = 640;
    for (const c of draft.canvases) {
      maxX = Math.max(maxX, c.topologyPos.x + CARD_W + 120);
      maxY = Math.max(maxY, c.topologyPos.y + CARD_H + 120);
    }
    return { width: maxX, height: maxY };
  }, [draft.canvases]);

  return (
    <div className="h-full flex flex-col bg-[#F8FAFC]">
      {/* Topology Toolbar */}
      <div className="px-5 py-2.5 bg-white border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-[#64748B]">
          <span className="font-medium text-[#0F172A]">多页面与独立交互组件拓扑</span>
          <span aria-hidden="true">·</span>
          <span>
            共 {draft.canvases.filter((c) => c.kind === 'page').length} 个页面 /{' '}
            {draft.canvases.filter((c) => c.kind !== 'page').length} 个弹窗抽屉 / {edges.length} 条虚线关联
          </span>
          <span aria-hidden="true">·</span>
          <span>拖动卡片可整理布局，点击虚线或卡片直接定位触发元素</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAddCanvas('page')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
            新建页面
          </button>
          <button
            type="button"
            onClick={() => onAddCanvas('modal')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
            新建弹窗
          </button>
          <button
            type="button"
            onClick={() => onAddCanvas('drawer')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
            新建抽屉
          </button>
        </div>
      </div>

      {/* Scrollable Topology Board */}
      <div ref={containerRef} className="flex-1 overflow-auto ae-dot-grid relative">
        <div
          className="relative"
          style={{ width: boardBounds.width, height: boardBounds.height }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          {/* Dashed Arrow SVG Layer */}
          <svg
            className="absolute inset-0 pointer-events-none"
            width={boardBounds.width}
            height={boardBounds.height}
          >
            <defs>
              <marker
                id="ae-topo-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
              </marker>
              <marker
                id="ae-topo-arrow-overlay"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F766E" />
              </marker>
            </defs>

            {edges.map((edge, idx) => {
              const src = draft.canvases.find((c) => c.id === edge.sourceCanvasId);
              const tgt = draft.canvases.find((c) => c.id === edge.targetCanvasId);
              if (!src || !tgt) return null;

              const srcCenterX = src.topologyPos.x + CARD_W / 2;
              const tgtCenterX = tgt.topologyPos.x + CARD_W / 2;
              const goingRight = tgtCenterX >= srcCenterX;

              const sx = goingRight ? src.topologyPos.x + CARD_W : src.topologyPos.x;
              const sy = src.topologyPos.y + CARD_H / 2 + ((idx % 3) - 1) * 14;
              const tx = goingRight ? tgt.topologyPos.x : tgt.topologyPos.x + CARD_W;
              const ty = tgt.topologyPos.y + CARD_H / 2 + ((idx % 3) - 1) * 14;
              const dist = Math.max(60, Math.abs(tx - sx) * 0.45);
              const c1x = goingRight ? sx + dist : sx - dist;
              const c2x = goingRight ? tx - dist : tx + dist;

              const pathD = `M ${sx} ${sy} C ${c1x} ${sy}, ${c2x} ${ty}, ${tx} ${ty}`;
              const midX = (sx + tx) / 2;
              const midY = (sy + ty) / 2;
              const isHovered = hoveredEdgeId === edge.id;
              const strokeColor = edge.kind === 'navigate' ? '#2563EB' : '#0F766E';

              return (
                <g key={edge.id} className="pointer-events-auto cursor-pointer">
                  {/* Wider invisible hit area */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={16}
                    onMouseEnter={() => setHoveredEdgeId(edge.id)}
                    onMouseLeave={() => setHoveredEdgeId(null)}
                    onClick={() =>
                      onSelectCanvasAndElement(edge.sourceCanvasId, edge.blockId, edge.overlayId)
                    }
                  />
                  <path
                    d={pathD}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isHovered ? 2.5 : 1.75}
                    strokeDasharray="6 5"
                    markerEnd={
                      edge.kind === 'navigate'
                        ? 'url(#ae-topo-arrow)'
                        : 'url(#ae-topo-arrow-overlay)'
                    }
                  />
                  <foreignObject x={midX - 68} y={midY - 13} width={136} height={26}>
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredEdgeId(edge.id)}
                      onMouseLeave={() => setHoveredEdgeId(null)}
                      onClick={() =>
                        onSelectCanvasAndElement(edge.sourceCanvasId, edge.blockId, edge.overlayId)
                      }
                      className={`w-full truncate px-2 py-0.5 text-[11px] font-medium bg-white border rounded text-center shadow-xs transition-colors cursor-pointer ${
                        isHovered
                          ? 'border-[#2563EB] text-[#2563EB]'
                          : 'border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      {edge.kind === 'navigate' ? '跳转' : '唤起'} · {edge.label}
                    </button>
                  </foreignObject>
                </g>
              );
            })}
          </svg>

          {/* Canvas & Standalone Overlay Artboard Cards */}
          {draft.canvases.map((canvas) => {
            const isPage = canvas.kind === 'page';
            const isModal = canvas.kind === 'modal';
            const triggerCount = canvas.blocks.reduce((acc, b) => {
              if (b.type === 'action_button' && b.interaction?.actionType === 'trigger_flow') {
                return acc + 1;
              }
              if (b.type === 'poster' && b.overlays) {
                return (
                  acc +
                  b.overlays.filter((ov) => ov.interaction.actionType === 'trigger_flow').length
                );
              }
              return acc;
            }, 0);

            return (
              <div
                key={canvas.id}
                onPointerDown={(e) => handlePointerDown(e, canvas)}
                style={{
                  left: canvas.topologyPos.x,
                  top: canvas.topologyPos.y,
                  width: CARD_W,
                  height: CARD_H,
                }}
                className={`absolute bg-white rounded-xl border transition-shadow select-none flex flex-col justify-between p-4 ${
                  dragging?.canvasId === canvas.id
                    ? 'border-[#2563EB] shadow-md cursor-grabbing z-20'
                    : 'border-[#E2E8F0] hover:border-[#94A3B8] shadow-xs cursor-grab z-10'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] mb-1.5">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#475569]">
                      {isPage ? (
                        <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
                      ) : isModal ? (
                        <SquareStack className="w-3.5 h-3.5 text-[#0F766E]" />
                      ) : (
                        <PanelRight className="w-3.5 h-3.5 text-[#0F766E]" />
                      )}
                      {isPage ? '页面' : isModal ? '独立弹窗' : '独立抽屉'}
                    </span>
                    {canvas.isDefault && (
                      <span className="text-[11px] font-medium text-[#2563EB]">默认入口</span>
                    )}
                  </div>

                  <h3 className="text-sm font-semibold text-[#0F172A] truncate">{canvas.name}</h3>
                  <p className="text-xs text-[#64748B] mt-1 ae-tabular">
                    {canvas.blocks.length} 个排版区块 · {triggerCount} 个流程触发点
                  </p>
                </div>

                <div className="pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between">
                  <span className="text-[11px] font-mono text-[#94A3B8]">
                    {canvas.desktopLayout === 'full' ? 'PC 通栏' : 'PC 居中'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectCanvasAndElement(canvas.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    进入装修
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
