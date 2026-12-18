import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Maximize2,
  Monitor,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  Smartphone,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ActivityCanvas,
  ActivityDraft,
  ActivityRecord,
  ExecutionStep,
  InteractionConfig,
  LeaderboardEntry,
  LedgerEntry,
  SandboxUser,
  TraceRecord,
  UiElementOverride,
} from '../types/engine';
import {
  createDefaultSandboxUsers,
  createInitialLeaderboard,
  executeFlow,
  getAssetValue,
  resolveInlineTemplate,
} from '../utils/runtimeEngine';
import {
  computeCanvasHeight,
  computeElasticOverlayHeight,
  createUid,
  resolveBlockLayout,
} from '../utils/storage';
import { FlowCanvasViewport, FlowIlluminationState } from './FlowCanvasViewport';
import { DiagnosticsConsole } from './DiagnosticsConsole';
import { RichTextView } from './RichTextView';

interface PreviewDiagnosticsProps {
  activity: ActivityRecord;
  allTraces: TraceRecord[];
  onRecordTrace: (trace: TraceRecord) => void;
  onMoveFlowNode: (flowId: string, nodeId: string, x: number, y: number) => void;
  onNotify: (type: 'success' | 'info' | 'error', text: string) => void;
}

export const PreviewDiagnostics: React.FC<PreviewDiagnosticsProps> = ({
  activity,
  allTraces,
  onRecordTrace,
  onMoveFlowNode,
  onNotify,
}) => {
  const [device, setDevice] = useState<'mobile' | 'pc'>('mobile');
  const [sourceMode, setSourceMode] = useState<'draft' | 'published'>('draft');
  const [pcDrawerMode, setPcDrawerMode] = useState<'collapsed' | 'standard' | 'expanded'>('standard');
  const [diagOpen, setDiagOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const activeData: ActivityDraft = useMemo(() => {
    if (sourceMode === 'published' && activity.publishedSnapshot) {
      return activity.publishedSnapshot.data;
    }
    return activity.draft;
  }, [activity, sourceMode]);

  const pages = useMemo(
    () => activeData.canvases.filter((c) => c.kind === 'page'),
    [activeData.canvases]
  );

  const defaultPage = useMemo(
    () => pages.find((p) => p.isDefault) || pages[0] || null,
    [pages]
  );

  const [currentPageId, setCurrentPageId] = useState<string>(defaultPage?.id || '');
  const [openOverlayId, setOpenOverlayId] = useState<string | null>(null);
  const [activeFlowId, setActiveFlowId] = useState<string>(activeData.flows[0]?.id || '');

  // Sandbox runtime state
  const [sandboxUsers, setSandboxUsers] = useState<SandboxUser[]>(() =>
    createDefaultSandboxUsers(activeData.assets)
  );
  const [selectedUserId, setSelectedUserId] = useState<string>('U-NEW-001');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    createInitialLeaderboard(createDefaultSandboxUsers(activeData.assets))
  );
  const [processedBizIds, setProcessedBizIds] = useState<Set<string>>(() => new Set());
  const [recentLedger, setRecentLedger] = useState<LedgerEntry[]>([]);
  const [lastSteps, setLastSteps] = useState<ExecutionStep[]>([]);

  // External event simulator inputs
  const [simBizId, setSimBizId] = useState('ORD-202612-001');
  const [simPayloadText, setSimPayloadText] = useState('{"amount": 128, "inviterId": "U-OLD-002"}');

  // Illumination animation state
  const timersRef = useRef<number[]>([]);
  const [illumination, setIllumination] = useState<FlowIlluminationState>({
    active: false,
    litNodeIds: new Set(),
    blockedNodeIds: new Set(),
    litEdgeIds: new Set(),
    currentNodeId: null,
    nodeBadges: {},
  });

  // Keep page/flow valid when activity changes
  useEffect(() => {
    if (!pages.some((p) => p.id === currentPageId) && defaultPage) {
      setCurrentPageId(defaultPage.id);
    }
  }, [pages, currentPageId, defaultPage]);

  useEffect(() => {
    if (!activeData.flows.some((f) => f.id === activeFlowId) && activeData.flows[0]) {
      setActiveFlowId(activeData.flows[0].id);
    }
  }, [activeData.flows, activeFlowId]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const currentUser = useMemo(
    () => sandboxUsers.find((u) => u.userId === selectedUserId) || sandboxUsers[0],
    [sandboxUsers, selectedUserId]
  );

  // Live UI overrides synced with currentUser.uiOverrides and updated step-by-step as flow illuminates
  const [liveUiOverrides, setLiveUiOverrides] = useState<Record<string, UiElementOverride>>({});
  useEffect(() => {
    setLiveUiOverrides(currentUser?.uiOverrides || {});
  }, [currentUser]);

  const currentPage = useMemo(
    () => pages.find((p) => p.id === currentPageId) || defaultPage,
    [pages, currentPageId, defaultPage]
  );

  const activeOverlayCanvas = useMemo(
    () => activeData.canvases.find((c) => c.id === openOverlayId) || null,
    [activeData.canvases, openOverlayId]
  );

  const activeFlow = useMemo(
    () => activeData.flows.find((f) => f.id === activeFlowId) || activeData.flows[0] || null,
    [activeData.flows, activeFlowId]
  );

  // Collect all external_event and schedule trigger nodes across all flows for the simulator bar
  const nonClickTriggers = useMemo(() => {
    const items: Array<{ flowId: string; flowName: string; nodeId: string; title: string; subType: 'external_event' | 'schedule'; eventType?: string }> = [];
    for (const f of activeData.flows) {
      for (const n of f.nodes) {
        if (n.category === 'trigger' && (n.subType === 'external_event' || n.subType === 'schedule')) {
          items.push({
            flowId: f.id,
            flowName: f.name,
            nodeId: n.id,
            title: n.title,
            subType: n.subType,
            eventType: n.config.eventType,
          });
        }
      }
    }
    return items;
  }, [activeData.flows]);

  const handleResetSandbox = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    const freshUsers = createDefaultSandboxUsers(activeData.assets);
    setSandboxUsers(freshUsers);
    setSelectedUserId(freshUsers[0].userId);
    setLeaderboard(createInitialLeaderboard(freshUsers));
    setProcessedBizIds(new Set());
    setRecentLedger([]);
    setLastSteps([]);
    setOpenOverlayId(null);
    if (defaultPage) setCurrentPageId(defaultPage.id);
    setIllumination({
      active: false,
      litNodeIds: new Set(),
      blockedNodeIds: new Set(),
      litEdgeIds: new Set(),
      currentNodeId: null,
      nodeBadges: {},
    });
    onNotify('info', '沙箱测试用户状态与账本已重置');
  };

  const animateAndApplySteps = (
    steps: ExecutionStep[],
    updatedUser: SandboxUser,
    updatedLeaderboard: LeaderboardEntry[],
    newBizIds: Set<string>,
    trace: TraceRecord
  ) => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];

    // Immediately record trace & bizIds
    setProcessedBizIds(newBizIds);
    onRecordTrace(trace);
    setLastSteps(steps);

    const litNodes = new Set<string>();
    const blockedNodes = new Set<string>();
    const litEdges = new Set<string>();
    const badges: Record<string, string> = {};

    setIllumination({
      active: true,
      litNodeIds: new Set(),
      blockedNodeIds: new Set(),
      litEdgeIds: new Set(),
      currentNodeId: null,
      nodeBadges: {},
    });

    steps.forEach((step, idx) => {
      const tid = window.setTimeout(() => {
        if (step.incomingEdgeId) litEdges.add(step.incomingEdgeId);
        if (step.outcome === 'blocked' || step.outcome === 'error') {
          blockedNodes.add(step.nodeId);
        } else {
          litNodes.add(step.nodeId);
        }
        badges[step.nodeId] = step.message;

        setIllumination({
          active: true,
          litNodeIds: new Set(litNodes),
          blockedNodeIds: new Set(blockedNodes),
          litEdgeIds: new Set(litEdges),
          currentNodeId: step.nodeId,
          nodeBadges: { ...badges },
        });

        // Apply UI side effects as each execution step illuminates
        if (step.openOverlayId) {
          setOpenOverlayId(step.openOverlayId);
        }
        if (step.navigatePageId) {
          setCurrentPageId(step.navigatePageId);
          setOpenOverlayId(null);
        }
        if (step.toastMessage) {
          onNotify(step.toastMessage.level, step.toastMessage.text);
        }
        if (step.uiPatch) {
          const { elementId, patch } = step.uiPatch;
          setLiveUiOverrides((prev) => ({
            ...prev,
            [elementId]: {
              ...(prev[elementId] || {}),
              ...patch,
            },
          }));
        }

        // On final step, sync full Page Store (user accounts, leaderboard, ledger)
        if (idx === steps.length - 1) {
          setSandboxUsers((prev) =>
            prev.map((u) => (u.userId === updatedUser.userId ? updatedUser : u))
          );
          setLeaderboard(updatedLeaderboard);
          if (trace.ledgerEntries.length > 0) {
            setRecentLedger((prev) => [...trace.ledgerEntries, ...prev].slice(0, 30));
          }
          // Clear current pulse ring slightly after finishing, keep path illuminated
          const endTid = window.setTimeout(() => {
            setIllumination((prev) => ({ ...prev, currentNodeId: null }));
          }, 500);
          timersRef.current.push(endTid);
        }
      }, idx * 300);

      timersRef.current.push(tid);
    });
  };

  const handleElementInteraction = (
    elementId: string,
    label: string,
    interaction?: InteractionConfig
  ) => {
    if (!interaction || interaction.actionType === 'none') return;

    // Always prefer bound flow execution when a matching page_click trigger node exists
    let matchedFlow = null;
    let matchedNode = null;
    for (const f of activeData.flows) {
      const node = f.nodes.find(
        (n) =>
          n.category === 'trigger' &&
          n.subType === 'page_click' &&
          n.config.triggerElementId === elementId
      );
      if (node) {
        matchedFlow = f;
        matchedNode = node;
        break;
      }
    }

    if (matchedFlow && matchedNode) {
      setActiveFlowId(matchedFlow.id);
      if (device === 'pc' && pcDrawerMode === 'collapsed') {
        setPcDrawerMode('standard');
      }

      const res = executeFlow({
        activityId: activity.id,
        draft: activeData,
        flow: matchedFlow,
        triggerNode: matchedNode,
        triggerSummary: `页面点击：${label}`,
        user: currentUser,
        leaderboard,
        processedBizIds,
        bizId: createUid('click'),
      });

      animateAndApplySteps(
        res.steps,
        res.updatedUser,
        res.updatedLeaderboard,
        res.newBizIds,
        res.trace
      );
      return;
    }

    // Legacy direct fallback for elements not yet migrated to a flow
    if (interaction.actionType === 'navigate_page' && interaction.targetCanvasId) {
      setCurrentPageId(interaction.targetCanvasId);
      setOpenOverlayId(null);
      return;
    }

    if (interaction.actionType === 'open_overlay' && interaction.targetCanvasId) {
      setOpenOverlayId(interaction.targetCanvasId);
      return;
    }

    if (interaction.actionType === 'trigger_flow') {
      onNotify('info', `元素「${label}」尚未在流程编排中绑定触发节点`);
    }
  };

  const handleFireNonClickTrigger = (
    flowId: string,
    nodeId: string,
    subType: 'external_event' | 'schedule'
  ) => {
    const flow = activeData.flows.find((f) => f.id === flowId);
    const node = flow?.nodes.find((n) => n.id === nodeId);
    if (!flow || !node) return;

    let parsedPayload: Record<string, unknown> = {};
    if (subType === 'external_event') {
      try {
        parsedPayload = JSON.parse(simPayloadText || '{}');
      } catch {
        onNotify('error', '外部事件 Payload JSON 格式不正确');
        return;
      }
    }

    setActiveFlowId(flow.id);
    if (device === 'pc' && pcDrawerMode === 'collapsed') {
      setPcDrawerMode('standard');
    }

    const bizId = subType === 'external_event' ? simBizId.trim() || createUid('evt') : createUid('cron');
    const res = executeFlow({
      activityId: activity.id,
      draft: activeData,
      flow,
      triggerNode: node,
      triggerSummary:
        subType === 'external_event'
          ? `外部事件：${node.config.eventType || node.title}`
          : `定时调度：${node.config.scheduleLabel || node.title}`,
      user: currentUser,
      leaderboard,
      processedBizIds,
      bizId,
      eventPayload: parsedPayload,
    });

    animateAndApplySteps(
      res.steps,
      res.updatedUser,
      res.updatedLeaderboard,
      res.newBizIds,
      res.trace
    );
  };

  // Interactive Page Renderer (MVVM Page Store Subscriber — Freeform WYSIWYG Layout)
  const renderCanvasContent = (canvas: ActivityCanvas) => (
    <div
      style={{
        backgroundColor: canvas.backgroundColor,
        backgroundImage: canvas.backgroundImageUrl
          ? `url(${canvas.backgroundImageUrl})`
          : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        minHeight:
          canvas.kind === 'page'
            ? computeCanvasHeight(canvas.blocks, 600)
            : computeElasticOverlayHeight(canvas.blocks, 28, 120),
      }}
      className="relative w-full"
    >
      {canvas.blocks.length === 0 ? (
        <div className="py-16 text-center text-xs text-[#94A3B8]">
          该画板暂无内容，请在「页面设计」中添加页面元素。
        </div>
      ) : (
        canvas.blocks.map((block, idx) => {
          const layout = resolveBlockLayout(block, idx);
          const uiOv = liveUiOverrides[block.id];
          if (uiOv?.visible === false) return null;
          const animClass =
            uiOv?.animation === 'pulse'
              ? 'ae-ui-pulse'
              : uiOv?.animation === 'bounce'
              ? 'ae-ui-bounce'
              : uiOv?.animation === 'shake'
              ? 'ae-ui-shake'
              : '';
          const effBg =
            block.type === 'action_button' || block.type === 'progress_bar'
              ? block.style.backgroundColor
              : uiOv?.backgroundColor || block.style.backgroundColor;
          const effTextColor = uiOv?.textColor || block.style.textColor;

          const hasBlockClick =
            block.type !== 'action_button' &&
            block.interaction &&
            block.interaction.actionType !== 'none';
          const blockClickLabel =
            block.interaction?.triggerLabel ||
            block.buttonText ||
            block.metricLabel ||
            block.progressTitle ||
            block.text?.slice(0, 14) ||
            '页面元素';

          return (
          <div
            key={block.id}
            onClick={
              hasBlockClick && !uiOv?.disabled
                ? () => handleElementInteraction(block.id, blockClickLabel, block.interaction)
                : undefined
            }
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
              zIndex: layout.zIndex,
              paddingTop: block.style.paddingY,
              paddingBottom: block.style.paddingY,
              paddingLeft: block.style.paddingX,
              paddingRight: block.style.paddingX,
              borderRadius: block.style.borderRadius,
              backgroundColor: effBg,
              color: effTextColor,
              textAlign: block.style.textAlign,
              border: uiOv?.borderColor ? `1.5px solid ${uiOv.borderColor}` : undefined,
              opacity: uiOv?.opacity !== undefined ? uiOv.opacity : undefined,
            }}
            className={`absolute transition-all duration-300 ${animClass} ${
              hasBlockClick
                ? uiOv?.disabled
                  ? 'cursor-not-allowed'
                  : 'cursor-pointer'
                : ''
            }`}
          >
            {block.type === 'heading' && (
              <h2
                style={{ fontSize: block.style.fontSize, color: effTextColor }}
                className="font-semibold leading-snug"
              >
                {uiOv?.text !== undefined
                  ? uiOv.text
                  : resolveInlineTemplate(block.text || '', currentUser, activeData.assets)}
              </h2>
            )}

            {block.type === 'paragraph' && (
              <p
                style={{ fontSize: block.style.fontSize, color: effTextColor }}
                className="leading-relaxed whitespace-pre-wrap"
              >
                {uiOv?.text !== undefined
                  ? uiOv.text
                  : resolveInlineTemplate(block.text || '', currentUser, activeData.assets)}
              </p>
            )}

            {block.type === 'rich_text' && (
              uiOv?.text !== undefined ? (
                <div
                  style={{ fontSize: block.style.fontSize, color: effTextColor }}
                  className="leading-relaxed whitespace-pre-wrap"
                >
                  {uiOv.text}
                </div>
              ) : (
                <RichTextView
                  html={block.richHtml}
                  fallbackText={block.text || ''}
                  resolveText={(t) => resolveInlineTemplate(t, currentUser, activeData.assets)}
                  baseStyle={{
                    fontSize: block.style.fontSize,
                    color: effTextColor,
                    textAlign: block.style.textAlign,
                  }}
                />
              )
            )}

            {block.type === 'divider' && <hr className="border-t border-[#CBD5E1]" />}

            {block.type === 'columns' && (
              <div className="grid grid-cols-2 gap-3 text-left">
                <div className="p-3 bg-white rounded-lg border border-[#E2E8F0]">
                  <div className="text-xs font-semibold text-[#0F172A]">{block.leftTitle}</div>
                  <div className="text-xs text-[#64748B] mt-1">{block.leftBody}</div>
                </div>
                <div className="p-3 bg-white rounded-lg border border-[#E2E8F0]">
                  <div className="text-xs font-semibold text-[#0F172A]">{block.rightTitle}</div>
                  <div className="text-xs text-[#64748B] mt-1">{block.rightBody}</div>
                </div>
              </div>
            )}

            {block.type === 'image' && block.imageUrl && (
              <img
                src={block.imageUrl}
                alt={block.imageAlt || '活动图片'}
                style={{ borderRadius: block.style.borderRadius }}
                className="w-full h-full object-cover"
              />
            )}

            {block.type === 'dynamic_metric' && (() => {
              const asset = activeData.assets.find((a) => a.id === block.assetId);
              const val = getAssetValue(currentUser, block.assetId, block.metricField);
              return (
                <div
                  style={{
                    backgroundColor: uiOv?.backgroundColor || '#FFFFFF',
                    borderColor: uiOv?.borderColor || '#E2E8F0',
                  }}
                  className="border rounded-lg p-3 transition-colors"
                >
                  <div
                    style={{ color: uiOv?.textColor || undefined }}
                    className="text-xs text-[#64748B]"
                  >
                    {uiOv?.text !== undefined ? uiOv.text : block.metricLabel}
                  </div>
                  <div
                    style={{ color: uiOv?.textColor || undefined }}
                    className="text-2xl font-mono font-semibold text-[#0F172A] ae-tabular mt-0.5 transition-all"
                  >
                    {val}
                    <span className="text-xs font-normal text-[#64748B] ml-1">
                      {asset?.unit || ''}
                    </span>
                  </div>
                </div>
              );
            })()}

            {block.type === 'progress_bar' && (() => {
              const val = getAssetValue(currentUser, block.assetId, block.metricField);
              const target = Math.max(1, block.progressTarget || 100);
              const pct = Math.min(100, Math.round((val / target) * 100));
              return (
                <div
                  style={{ borderColor: uiOv?.borderColor || '#E2E8F0' }}
                  className="border rounded-lg p-3 bg-white text-left"
                >
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span
                      style={{ color: uiOv?.textColor || undefined }}
                      className="font-medium text-[#0F172A]"
                    >
                      {uiOv?.text !== undefined ? uiOv.text : block.progressTitle}
                    </span>
                    <span className="font-mono text-[#475569] ae-tabular">
                      {val} / {target}（{pct}%）
                    </span>
                  </div>
                  <div className="h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: uiOv?.backgroundColor || block.progressColor || '#2563EB',
                      }}
                    />
                  </div>
                </div>
              );
            })()}

            {block.type === 'action_button' && (
              <button
                type="button"
                disabled={uiOv?.disabled === true}
                onClick={() => {
                  if (uiOv?.disabled === true) return;
                  handleElementInteraction(
                    block.id,
                    block.interaction?.triggerLabel || block.buttonText || '按钮',
                    block.interaction
                  );
                }}
                style={
                  block.buttonImageUrl
                    ? undefined
                    : {
                        backgroundColor: uiOv?.backgroundColor || block.buttonBgColor || '#2563EB',
                        color: uiOv?.textColor || block.buttonTextColor || '#FFFFFF',
                        borderRadius: block.style.borderRadius,
                        border: uiOv?.borderColor ? `1.5px solid ${uiOv.borderColor}` : undefined,
                      }
                }
                className={
                  block.buttonImageUrl
                    ? `w-full h-full flex items-center justify-center overflow-hidden transition-transform ${
                        uiOv?.disabled ? 'opacity-50 cursor-not-allowed' : 'active:scale-95 cursor-pointer'
                      }`
                    : `w-full py-2.5 px-4 text-sm font-medium transition-all ${
                        uiOv?.disabled
                          ? 'opacity-75 cursor-not-allowed'
                          : 'active:scale-[0.98] cursor-pointer'
                      }`
                }
              >
                {block.buttonImageUrl ? (
                  <img
                    src={block.buttonImageUrl}
                    alt={uiOv?.text || block.buttonText || '按钮'}
                    style={{
                      borderRadius: block.style.borderRadius,
                      objectFit: block.buttonImageFit || 'contain',
                    }}
                    className="w-full h-full"
                  />
                ) : (
                  uiOv?.text !== undefined ? uiOv.text : block.buttonText || '立即触发'
                )}
              </button>
            )}

            {block.type === 'repeater' && (
              <div className="border border-[#E2E8F0] rounded-lg p-3 bg-white text-left">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    {uiOv?.text !== undefined ? uiOv.text : block.repeaterTitle || '动态列表'}
                  </span>
                  <span className="text-[11px] text-[#64748B] ae-tabular">
                    共 {leaderboard.length} 条
                  </span>
                </div>
                <div className="space-y-1.5">
                  {leaderboard.map((row, rIdx) => (
                    <div
                      key={row.userId}
                      style={{ backgroundColor: block.repeaterItemBg || '#F8FAFC' }}
                      className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs ${
                        row.userId === currentUser.userId
                          ? 'border-[#2563EB] bg-[#EFF6FF]/60'
                          : 'border-[#E2E8F0]/70'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {block.repeaterShowRank !== false && (
                          <span className="font-mono font-semibold text-[#2563EB] w-4 ae-tabular">
                            {rIdx + 1}
                          </span>
                        )}
                        <span className="text-[#0F172A] font-medium truncate">{row.nickname}</span>
                        <span className="text-[11px] text-[#64748B] shrink-0">· {row.teamName}</span>
                      </div>
                      <span className="font-mono font-semibold text-[#0F172A] ae-tabular shrink-0 ml-2">
                        {row.score} {block.repeaterScoreLabel || ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {block.type === 'poster' && (
              <div
                style={{
                  height: block.posterHeight || 320,
                  borderRadius: block.style.borderRadius,
                }}
                className="relative w-full overflow-hidden border border-[#E2E8F0] bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0]/60 to-[#DBEAFE]/50"
              >
                {block.imageUrl && (
                  <img
                    src={block.imageUrl}
                    alt={block.imageAlt || '海报'}
                    className="w-full h-full object-cover"
                  />
                )}
                {(block.overlays || []).map((ov) => {
                  const ovPatch = liveUiOverrides[ov.id];
                  if (ovPatch?.visible === false) return null;
                  const ovAnim =
                    ovPatch?.animation === 'pulse'
                      ? 'ae-ui-pulse'
                      : ovPatch?.animation === 'bounce'
                      ? 'ae-ui-bounce'
                      : ovPatch?.animation === 'shake'
                      ? 'ae-ui-shake'
                      : '';

                  if (ov.kind === 'live_badge') {
                    const val = getAssetValue(currentUser, ov.assetId, ov.metricField);
                    return (
                      <div
                        key={ov.id}
                        style={{
                          left: `${ov.x}%`,
                          top: `${ov.y}%`,
                          width: `${ov.w}%`,
                          height: `${ov.h}%`,
                          zIndex: ov.zIndex,
                          backgroundColor:
                            ovPatch?.backgroundColor || ov.backgroundColor || 'rgba(15,23,42,0.78)',
                          color: ovPatch?.textColor || ov.textColor || '#FFFFFF',
                          borderRadius: ov.borderRadius ?? 8,
                          border: ovPatch?.borderColor ? `1.5px solid ${ovPatch.borderColor}` : undefined,
                          opacity: ovPatch?.opacity !== undefined ? ovPatch.opacity : undefined,
                        }}
                        className={`absolute flex items-center justify-center text-xs font-mono font-medium ae-tabular px-2 transition-all ${ovAnim}`}
                      >
                        {ovPatch?.text !== undefined
                          ? ovPatch.text
                          : `${ov.prefixText || ''}${val}${ov.suffixText || ''}`}
                      </div>
                    );
                  }
                  return (
                    <button
                      key={ov.id}
                      type="button"
                      disabled={ovPatch?.disabled === true}
                      onClick={() => {
                        if (ovPatch?.disabled === true) return;
                        handleElementInteraction(
                          ov.id,
                          ov.interaction.triggerLabel || ov.label,
                          ov.interaction
                        );
                      }}
                      style={{
                        left: `${ov.x}%`,
                        top: `${ov.y}%`,
                        width: `${ov.w}%`,
                        height: `${ov.h}%`,
                        zIndex: ov.zIndex,
                        backgroundColor: ovPatch?.backgroundColor
                          ? ovPatch.backgroundColor
                          : ov.imageUrl
                          ? 'transparent'
                          : ov.kind === 'hotspot'
                          ? 'rgba(37,99,235,0.08)'
                          : ov.backgroundColor || '#2563EB',
                        color: ovPatch?.textColor || ov.textColor || '#FFFFFF',
                        borderRadius: ov.borderRadius ?? 8,
                        border: ovPatch?.borderColor ? `1.5px solid ${ovPatch.borderColor}` : undefined,
                        opacity: ovPatch?.opacity !== undefined ? ovPatch.opacity : undefined,
                      }}
                      className={`absolute flex items-center justify-center text-xs font-medium transition-all ${ovAnim} ${
                        ovPatch?.disabled
                          ? 'opacity-65 cursor-not-allowed'
                          : 'active:scale-95 cursor-pointer'
                      } ${
                        !ovPatch?.borderColor && ov.kind === 'hotspot'
                          ? 'border border-dashed border-[#2563EB]/60'
                          : ''
                      }`}
                    >
                      {ov.imageUrl && !ovPatch?.text ? (
                        <img
                          src={ov.imageUrl}
                          alt={ov.label}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="truncate px-2">
                          {ovPatch?.text !== undefined ? ovPatch.text : ov.label}
                        </span>
                      )}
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
  );

  // Reusable Sandbox & Event Simulator Panel
  const renderSandboxInspector = () => (
    <div className="bg-white border-l border-[#E2E8F0] flex flex-col h-full overflow-hidden">
      <div className="p-3 border-b border-[#E2E8F0] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#0F172A]">沙箱账户与资产明细</span>
          <button
            type="button"
            onClick={() =>
              setSandboxUsers((prev) =>
                prev.map((u) =>
                  u.userId === currentUser.userId ? { ...u, registered: !u.registered } : u
                )
              )
            }
            className="text-[11px] text-[#2563EB] hover:underline cursor-pointer"
          >
            切换为{currentUser.registered ? '未报名' : '已报名'}
          </button>
        </div>

        {/* User Participation & Team Status Summary */}
        <div className="text-[11px] text-[#475569] flex flex-wrap items-center gap-x-2 gap-y-1 ae-tabular">
          <span className={currentUser.registered ? 'text-[#16A34A] font-medium' : 'text-[#64748B]'}>
            {currentUser.registered ? '已报名' : '未报名'}
          </span>
          <span className="text-[#CBD5E1]">·</span>
          <span>参与 {currentUser.participationCount || 0} 次</span>
          <span className="text-[#CBD5E1]">·</span>
          <span>{currentUser.checkedInToday ? `今日已签(${currentUser.checkinStreak}天)` : '今日未签'}</span>
          <span className="text-[#CBD5E1]">·</span>
          <span>助力 {currentUser.assistCount || 0}</span>
          <span className="text-[#CBD5E1]">·</span>
          <span>{currentUser.teamName}</span>
        </div>

        {/* User Asset Balances */}
        {activeData.assets.length === 0 ? (
          <p className="text-[11px] text-[#94A3B8]">暂无资产（在流程组件中就地新建后实时展示）</p>
        ) : (
          <div className="space-y-1">
            {activeData.assets.map((a) => {
              const acc = currentUser.accounts[a.id] || {
                available_balance: 0,
                total_earned: 0,
              };
              return (
                <div
                  key={a.id}
                  className="flex items-center justify-between text-xs px-2.5 py-1.5 bg-[#F8FAFC] rounded-md border border-[#E2E8F0]/70"
                >
                  <span className="font-medium text-[#0F172A] truncate">{a.name}</span>
                  <span className="font-mono text-[11px] text-[#475569] ae-tabular shrink-0 ml-2">
                    可用 <strong className="text-[#0F172A]">{acc.available_balance}</strong> · 累计{' '}
                    {acc.total_earned}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* External Event & Scheduled Task Simulator */}
      {nonClickTriggers.length > 0 && (
        <div className="p-3 border-b border-[#E2E8F0] space-y-2 bg-[#F8FAFC]/60">
          <div className="text-xs font-semibold text-[#0F172A]">外部事件 / 定时开奖模拟器</div>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={simBizId}
              onChange={(e) => setSimBizId(e.target.value)}
              placeholder="bizId（测幂等）"
              className="px-2 py-1 text-[11px] font-mono bg-white border border-[#E2E8F0] rounded"
            />
            <button
              type="button"
              onClick={() => setSimBizId(`ORD-${Date.now().toString().slice(-6)}`)}
              className="px-2 py-1 text-[11px] text-[#475569] bg-white border border-[#E2E8F0] hover:border-[#2563EB] rounded cursor-pointer"
            >
              刷新 bizId
            </button>
          </div>
          <input
            type="text"
            value={simPayloadText}
            onChange={(e) => setSimPayloadText(e.target.value)}
            placeholder='{"amount": 128}'
            className="w-full px-2 py-1 text-[11px] font-mono bg-white border border-[#E2E8F0] rounded"
          />
          <div className="flex flex-wrap gap-1.5">
            {nonClickTriggers.map((trig) => (
              <button
                key={trig.nodeId}
                type="button"
                onClick={() =>
                  handleFireNonClickTrigger(trig.flowId, trig.nodeId, trig.subType)
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md cursor-pointer"
              >
                {trig.subType === 'external_event' ? (
                  <Radio className="w-3 h-3" />
                ) : (
                  <Clock className="w-3 h-3" />
                )}
                模拟：{trig.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Real-time Step Execution & Ledger Stream */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {lastSteps.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[#475569]">最近一次流转路径</div>
            {lastSteps.map((s) => (
              <div
                key={`${s.nodeId}-${s.stepIndex}`}
                className="px-2.5 py-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[11px]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#0F172A]">{s.nodeTitle}</span>
                  <span
                    className={
                      s.outcome === 'blocked' ? 'text-[#DC2626] font-medium' : 'text-[#16A34A]'
                    }
                  >
                    {s.outcome === 'blocked' ? '拦截' : '命中'}
                  </span>
                </div>
                <div className="text-[#475569] mt-0.5">{s.message}</div>
                {s.detail && <div className="text-[10px] font-mono text-[#64748B] mt-0.5">{s.detail}</div>}
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-[#475569]">实时资产流水明细</div>
          {recentLedger.length === 0 ? (
            <p className="text-[11px] text-[#94A3B8]">点击预览页面按钮后将实时打印资产增减流水。</p>
          ) : (
            recentLedger.map((le) => (
              <div
                key={le.id}
                className="flex items-center justify-between text-[11px] py-1 border-b border-[#F1F5F9]"
              >
                <span className="text-[#334155] truncate">{le.assetName} · {le.reason}</span>
                <span
                  className={`font-mono font-semibold ae-tabular shrink-0 ml-2 ${
                    le.delta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                  }`}
                >
                  {le.delta >= 0 ? `+${le.delta}` : le.delta}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );

  // Reusable Flow Panel Header + Draggable Canvas
  const renderFlowPane = () => (
    <div className="flex-1 min-w-0 h-full flex flex-col bg-[#F8FAFC]">
      <div className="px-3 py-2 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {activeData.flows.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFlowId(f.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                activeFlow?.id === f.id
                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {f.name}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-[#64748B] whitespace-nowrap hidden xl:inline">
          预览过程中仍可自由拖动节点与滚轮缩放画布
        </span>
      </div>
      <div className="flex-1 min-h-0">
        {activeFlow ? (
          <FlowCanvasViewport
            flow={activeFlow}
            editable={false}
            illumination={illumination}
            onMoveNode={(nodeId, x, y) => onMoveFlowNode(activeFlow.id, nodeId, x, y)}
            emptyHint="该流程尚未编排节点，请返回「流程编排」添加触发时机与执行组件。"
          />
        ) : null}
      </div>
    </div>
  );

  const previewUrl = `${window.location.origin}/?sandbox=${activity.id}&mode=${sourceMode}`;

  if (diagOpen) {
    return (
      <div className="h-full">
        <DiagnosticsConsole
          traces={allTraces}
          defaultActivityId={activity.id}
          onClose={() => setDiagOpen(false)}
          embedded
        />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-[#F8FAFC]">
      {/* Preview Top Control Strip */}
      <div className="px-4 py-2 bg-white border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Device Viewport Toggle (US-4.1) */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                device === 'mobile'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              移动端
            </button>
            <button
              type="button"
              onClick={() => setDevice('pc')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                device === 'pc'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              PC 桌面端
            </button>
          </div>

          {/* Draft vs Published Snapshot Toggle (US-2.4) */}
          {activity.publishedSnapshot && (
            <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              <button
                type="button"
                onClick={() => setSourceMode('draft')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  sourceMode === 'draft'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B]'
                }`}
              >
                当前草稿
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('published')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  sourceMode === 'published'
                    ? 'bg-white text-[#16A34A] shadow-xs'
                    : 'text-[#64748B]'
                }`}
              >
                发布快照 v{activity.publishedSnapshot.version}
              </button>
            </div>
          )}

          {/* Sandbox User Selector */}
          <div className="flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[#64748B]" />
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="px-2.5 py-1 text-xs bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
            >
              {sandboxUsers.map((u) => (
                <option key={u.userId} value={u.userId}>
                  {u.nickname}（{u.userId} · {u.registered ? '已报名' : '未报名'}）
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleResetSandbox}
              title="一键重置测试状态"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-[#475569] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              重置状态
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            白名单真机预览
          </button>
          <button
            type="button"
            onClick={() => setDiagOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5" />
            全链路诊断台
          </button>
        </div>
      </div>

      {/* Main Viewport Area: Mobile Side-by-Side vs PC Spacious Desktop + Collapsible Bottom Flow Drawer */}
      {device === 'mobile' ? (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left: Mobile Phone Viewport */}
          <div className="w-[430px] shrink-0 border-r border-[#E2E8F0] bg-[#F1F5F9]/70 flex flex-col items-center py-5 px-4 overflow-y-auto">
            {/* Page Switcher Tabs */}
            {pages.length > 1 && (
              <div className="flex items-center gap-1 mb-3 flex-wrap justify-center">
                {pages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setCurrentPageId(p.id);
                      setOpenOverlayId(null);
                    }}
                    className={`px-2.5 py-1 text-xs rounded-md cursor-pointer ${
                      currentPage?.id === p.id
                        ? 'bg-[#0F172A] text-white font-medium'
                        : 'bg-white text-[#475569] border border-[#E2E8F0]'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}

            {/* Mobile Frame */}
            <div className="relative w-[375px] h-[667px] bg-white border border-[#CBD5E1] rounded-[28px] shadow-sm overflow-hidden flex flex-col shrink-0">
              <div className="px-5 py-2.5 border-b border-[#F1F5F9] bg-white flex items-center justify-between text-[11px] text-[#64748B] shrink-0">
                <span className="font-medium text-[#0F172A] truncate">
                  {currentPage?.name || '活动页面'}
                </span>
                <span className="font-mono ae-tabular">375×667</span>
              </div>
              <div className="flex-1 overflow-y-auto relative">
                {currentPage && renderCanvasContent(currentPage)}
              </div>

              {/* Live Modal / Drawer Overlay anchored to visible Phone Screen */}
              {activeOverlayCanvas && (
                <div
                  className={`absolute inset-0 z-30 bg-[#0F172A]/45 flex ${
                    activeOverlayCanvas.kind === 'drawer'
                      ? 'items-end justify-center'
                      : 'items-center justify-center p-3'
                  }`}
                  onClick={() => setOpenOverlayId(null)}
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`bg-white w-full overflow-hidden shadow-xl flex flex-col ${
                      activeOverlayCanvas.kind === 'drawer'
                        ? 'rounded-t-2xl max-h-[88%]'
                        : 'rounded-2xl max-h-[88%]'
                    }`}
                  >
                    <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
                      <span className="text-xs font-semibold text-[#0F172A]">
                        {activeOverlayCanvas.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOpenOverlayId(null)}
                        className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="overflow-y-auto">
                      {renderCanvasContent(activeOverlayCanvas)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Live-Lit Draggable Flowchart + Sandbox Inspector */}
          <div className="flex-1 min-w-0 flex overflow-hidden">
            {renderFlowPane()}
            <div className="w-76 shrink-0 h-full">{renderSandboxInspector()}</div>
          </div>
        </div>
      ) : (
        /* PC DESKTOP MODE: Spacious Full-Width Desktop Canvas + Collapsible Bottom Flow & Sandbox Drawer */
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Spacious PC Viewport (NEVER squished!) */}
          <div className="relative flex-1 min-h-[260px] overflow-hidden flex flex-col">
            <div className="flex-1 overflow-auto bg-[#E2E8F0]/40 p-6 flex flex-col items-center">
              {pages.length > 1 && (
                <div className="flex items-center gap-1.5 mb-4">
                  {pages.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setCurrentPageId(p.id);
                        setOpenOverlayId(null);
                      }}
                      className={`px-3 py-1 text-xs rounded-md cursor-pointer ${
                        currentPage?.id === p.id
                          ? 'bg-[#0F172A] text-white font-medium'
                          : 'bg-white text-[#475569] border border-[#E2E8F0]'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}

              <div
                className={`relative bg-white border border-[#CBD5E1] rounded-xl shadow-xs overflow-hidden min-h-[380px] ${
                  currentPage?.desktopLayout === 'full' ? 'w-full max-w-[1200px]' : 'w-full max-w-[820px]'
                }`}
              >
                <div className="px-4 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B]">
                  <span className="font-medium text-[#0F172A]">
                    PC 桌面视口 · {currentPage?.name || '活动页面'}
                  </span>
                  <span className="font-mono text-[11px]">
                    {currentPage?.desktopLayout === 'full' ? '通栏宽屏布局' : '桌面居中布局'}
                  </span>
                </div>

                <div className="relative">
                  {currentPage && renderCanvasContent(currentPage)}
                </div>
              </div>
            </div>

            {/* Modal / Drawer Overlay anchored to visible PC Screen Center */}
            {activeOverlayCanvas && (
              <div
                className={`absolute inset-0 z-30 bg-[#0F172A]/45 flex ${
                  activeOverlayCanvas.kind === 'drawer'
                    ? 'justify-end items-end'
                    : 'items-center justify-center p-6'
                }`}
                onClick={() => setOpenOverlayId(null)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`bg-white shadow-2xl overflow-hidden flex flex-col ${
                    activeOverlayCanvas.kind === 'drawer'
                      ? 'w-96 max-h-[92%] border-l border-t border-[#E2E8F0] rounded-tl-2xl'
                      : 'w-[360px] max-w-full rounded-2xl max-h-[88%]'
                  }`}
                >
                  <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {activeOverlayCanvas.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenOverlayId(null)}
                      className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="overflow-y-auto">
                    {renderCanvasContent(activeOverlayCanvas)}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Collapsible / Resizable Live-Lit Flow Drawer for PC Mode */}
          <div
            className={`bg-white border-t border-[#CBD5E1] flex flex-col transition-all ${
              pcDrawerMode === 'collapsed'
                ? 'h-10'
                : pcDrawerMode === 'expanded'
                ? 'h-[58%]'
                : 'h-[320px]'
            }`}
          >
            <div className="h-10 shrink-0 px-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                <Play className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>PC 同屏联动流程图与沙箱面板（可自由拖动节点与缩放）</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPcDrawerMode((m) => (m === 'expanded' ? 'standard' : 'expanded'))
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[#475569] hover:text-[#0F172A] rounded cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  {pcDrawerMode === 'expanded' ? '恢复标准高度' : '大屏展开'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPcDrawerMode((m) => (m === 'collapsed' ? 'standard' : 'collapsed'))
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[#475569] hover:text-[#0F172A] rounded cursor-pointer"
                >
                  {pcDrawerMode === 'collapsed' ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      展开流程图
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      收起
                    </>
                  )}
                </button>
              </div>
            </div>

            {pcDrawerMode !== 'collapsed' && (
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {renderFlowPane()}
                <div className="w-80 shrink-0 h-full">{renderSandboxInspector()}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Whitelist Real-Device Preview Modal (US-4.3) */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
          onClick={() => setQrOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-xl shadow-lg p-6 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">白名单端内真机预览</h3>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Clean Deterministic SVG QR Matrix */}
            <div className="w-40 h-40 mx-auto p-3 border border-[#E2E8F0] rounded-xl bg-white">
              <svg viewBox="0 0 21 21" className="w-full h-full fill-[#0F172A]">
                {/* Finder Patterns */}
                <path d="M0,0 h7 v7 h-7 z M1,1 v5 h5 v-5 z M2,2 h3 v3 h-3 z" />
                <path d="M14,0 h7 v7 h-7 z M15,1 v5 h5 v-5 z M16,2 h3 v3 h-3 z" />
                <path d="M0,14 h7 v7 h-7 z M1,15 v5 h5 v-5 z M2,16 h3 v3 h-3 z" />
                {/* Deterministic Data Modules seeded by activity.id */}
                {Array.from({ length: 120 }).map((_, idx) => {
                  const x = (idx % 11) + 5;
                  const y = Math.floor(idx / 11) + 5;
                  if (x >= 14 && y <= 7) return null;
                  if (x <= 7 && y >= 14) return null;
                  const code = activity.id.charCodeAt(idx % activity.id.length);
                  if ((code + idx * 7) % 3 !== 0) return null;
                  return <rect key={idx} x={x} y={y} width="1" height="1" />;
                })}
              </svg>
            </div>

            <div className="text-xs text-[#64748B] leading-relaxed">
              无需全量发布，扫码或复制下方白名单链接即可在真机端内验证自由画布渲染与接口联调。
            </div>

            <div className="flex items-center gap-1.5 p-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
              <input
                type="text"
                readOnly
                value={previewUrl}
                className="flex-1 bg-transparent text-[11px] font-mono text-[#334155] focus:outline-none truncate"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(previewUrl);
                  onNotify('success', '白名单预览链接已复制');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF] rounded cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                复制
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
