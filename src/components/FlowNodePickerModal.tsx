import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  Link2,
  MousePointerClick,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { ActivityDraft, FlowNode } from '../types/engine';
import { collectTriggerElements, findBoundFlowForElement } from '../utils/storage';
import { FlowCanvasViewport } from './FlowCanvasViewport';

interface FlowNodePickerModalProps {
  open: boolean;
  draft: ActivityDraft;
  elementId: string;
  elementLabel: string;
  onClose: () => void;
  onBindNode: (flowId: string, nodeId: string, openFlowAfter: boolean) => void;
  onCreateNewFlow: () => void;
}

export const FlowNodePickerModal: React.FC<FlowNodePickerModalProps> = ({
  open,
  draft,
  elementId,
  elementLabel,
  onClose,
  onBindNode,
  onCreateNewFlow,
}) => {
  const currentBound = useMemo(
    () => findBoundFlowForElement(draft, elementId),
    [draft, elementId]
  );

  const [selectedFlowId, setSelectedFlowId] = useState<string>('');
  const [pickedNodeId, setPickedNodeId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initialFlowId =
      currentBound?.flowId ||
      draft.flows.find((f) => f.nodes.length > 0)?.id ||
      draft.flows[0]?.id ||
      '';
    setSelectedFlowId(initialFlowId);
    setPickedNodeId(currentBound?.node.id || null);
  }, [open, currentBound, draft.flows]);

  const activeFlow = useMemo(
    () => draft.flows.find((f) => f.id === selectedFlowId) || draft.flows[0] || null,
    [draft.flows, selectedFlowId]
  );

  const triggerElements = useMemo(() => collectTriggerElements(draft), [draft]);

  const pickedNode: FlowNode | null = useMemo(
    () => activeFlow?.nodes.find((n) => n.id === pickedNodeId) || null,
    [activeFlow, pickedNodeId]
  );

  const boundNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (currentBound && activeFlow && currentBound.flowId === activeFlow.id) {
      set.add(currentBound.node.id);
    }
    return set;
  }, [currentBound, activeFlow]);

  if (!open) return null;

  const getExistingBindingInfo = (node: FlowNode): string | null => {
    if (node.category !== 'trigger' || node.subType !== 'page_click') return null;
    if (!node.config.triggerElementId) return null;
    if (node.config.triggerElementId === elementId) return '当前已绑定到该 UI 元素';
    const found = triggerElements.find((t) => t.elementId === node.config.triggerElementId);
    if (found) {
      return `当前已关联「${found.canvasName} · ${found.label}」，重新绑定后将切换为当前元素`;
    }
    return '原绑定的 UI 元素已删除，绑定后将直接复用此流程触发节点';
  };

  const getBindHint = (node: FlowNode | null): string => {
    if (!node) {
      return '请在右侧可视化流程图中直接点击任意节点进行绑定，或点击左下角直接添加新流程';
    }
    if (node.category === 'trigger' && node.subType === 'page_click') {
      const existing = getExistingBindingInfo(node);
      return existing
        ? `已选触发节点「${node.title}」：${existing}`
        : `已选页面点击触发节点「${node.title}」：确认后将直接把当前 UI 元素绑定至此入口`;
    }
    if (node.category === 'trigger') {
      return `已选触发节点「${node.title}」：确认后将在旁侧新增页面点击触发节点，并自动连接至相同的下游流程（不破坏原触发器）`;
    }
    return `已选流程节点「${node.title}」：确认后将在该节点前方自动新增页面点击触发入口并连线至「${node.title}」`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[82vh] max-h-[760px] bg-white border border-[#E2E8F0] rounded-xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[#2563EB] shrink-0" />
              <h3 className="text-sm font-semibold text-[#0F172A]">可视化选择绑定流程节点</h3>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5 truncate">
              当前交互元素：<span className="font-medium text-[#0F172A]">{elementLabel}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#64748B] hover:text-[#0F172A] rounded-lg hover:bg-[#F1F5F9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Body: Left Flow List + Right Visual Flow Canvas */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Flow Selector */}
          <aside className="w-60 shrink-0 border-r border-[#E2E8F0] bg-[#F8FAFC] flex flex-col overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#475569]">
                已有流程（{draft.flows.length}）
              </span>
              <button
                type="button"
                onClick={onCreateNewFlow}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                新建流程
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {draft.flows.map((flow) => {
                const isActive = activeFlow?.id === flow.id;
                const isFlowBoundHere = currentBound?.flowId === flow.id;
                const clickTriggers = flow.nodes.filter(
                  (n) => n.category === 'trigger' && n.subType === 'page_click'
                ).length;
                return (
                  <button
                    key={flow.id}
                    type="button"
                    onClick={() => {
                      setSelectedFlowId(flow.id);
                      if (currentBound?.flowId === flow.id) {
                        setPickedNodeId(currentBound.node.id);
                      } else {
                        const firstClick = flow.nodes.find(
                          (n) => n.category === 'trigger' && n.subType === 'page_click'
                        );
                        setPickedNodeId(firstClick?.id || flow.nodes[0]?.id || null);
                      }
                    }}
                    className={`w-full px-3 py-2 rounded-lg text-left border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-white border-[#2563EB] shadow-xs'
                        : 'bg-transparent border-transparent hover:bg-white/80 hover:border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-xs truncate ${
                          isActive ? 'font-semibold text-[#1D4ED8]' : 'font-medium text-[#0F172A]'
                        }`}
                      >
                        {flow.name}
                      </span>
                      {isFlowBoundHere && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5 ae-tabular">
                      {flow.nodes.length} 个节点
                      {clickTriggers > 0 ? ` · ${clickTriggers} 个点击入口` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Interactive Visual Flow Graph */}
          <div className="flex-1 min-w-0 flex flex-col bg-[#F8FAFC]">
            {/* Guidance Banner */}
            <div className="px-4 py-2.5 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <MousePointerClick className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                <span className="text-xs text-[#334155] truncate">{getBindHint(pickedNode)}</span>
              </div>
              {pickedNode && (
                <span className="text-[11px] font-mono text-[#2563EB] bg-[#EFF6FF] px-2 py-0.5 rounded shrink-0">
                  已选：{pickedNode.title}
                </span>
              )}
            </div>

            {/* Flow Canvas */}
            <div className="flex-1 min-h-0 relative">
              {activeFlow && activeFlow.nodes.length > 0 ? (
                <FlowCanvasViewport
                  flow={activeFlow}
                  editable={false}
                  selectionMode
                  selectedNodeId={pickedNodeId}
                  boundNodeIds={boundNodeIds}
                  onSelectNode={(nid) => setPickedNodeId(nid)}
                  onMoveNode={() => {}}
                />
              ) : (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-3 ae-dot-grid">
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center text-[#64748B]">
                    <GitBranch className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <div className="text-xs font-semibold text-[#0F172A]">
                      {activeFlow ? `流程「${activeFlow.name}」暂无节点` : '当前还没有流程'}
                    </div>
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      你可以选择左侧其他已有流程，或直接点击下方按钮新建流程并自动创建触发入口。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onCreateNewFlow}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    直接添加新流程并编排
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onCreateNewFlow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded-lg transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            不选择现有节点，直接添加新流程
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!activeFlow || !pickedNode}
              onClick={() => {
                if (activeFlow && pickedNode) {
                  onBindNode(activeFlow.id, pickedNode.id, false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              确认绑定节点
            </button>
            <button
              type="button"
              disabled={!activeFlow || !pickedNode}
              onClick={() => {
                if (activeFlow && pickedNode) {
                  onBindNode(activeFlow.id, pickedNode.id, true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
            >
              <GitBranch className="w-3.5 h-3.5" />
              绑定并进入编排
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
