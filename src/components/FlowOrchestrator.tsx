import React, { useMemo } from 'react';
import {
  CalendarCheck,
  Clock,
  Copy,
  Dices,
  ExternalLink,
  Filter,
  Flag,
  Gift,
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
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ActionSubType,
  ActivityDraft,
  ActivityFlow,
  AssetDefinition,
  ConditionSubType,
  FlowNode,
  FlowNodeCategory,
  LedgerMetricField,
  LotteryPrize,
  LotteryWeightRule,
  TriggerSubType,
} from '../types/engine';
import { collectTriggerElements, collectUiTargetElements, createUid } from '../utils/storage';
import { buildFlowDataFields } from '../utils/flowDataCatalog';
import { FlowCanvasViewport } from './FlowCanvasViewport';
import { ChineseConditionBuilder } from './ChineseConditionBuilder';

interface FlowOrchestratorProps {
  activityId: string;
  draft: ActivityDraft;
  activeFlowId: string;
  selectedNodeId: string | null;
  onSelectFlow: (flowId: string) => void;
  onSelectNode: (nodeId: string | null) => void;
  onUpdateDraft: (updater: (prev: ActivityDraft) => ActivityDraft) => void;
  onRequestInlineAsset: (onCreated: (asset: AssetDefinition) => void) => void;
}

const NODE_PALETTE: Array<{
  group: 'trigger' | 'condition' | 'common_action' | 'asset_action';
  category: FlowNodeCategory;
  subType: TriggerSubType | ConditionSubType | ActionSubType;
  label: string;
  icon: React.ReactNode;
}> = [
  // 触发时机
  { group: 'trigger', category: 'trigger', subType: 'page_click', label: '页面元素点击', icon: <MousePointerClick className="w-3.5 h-3.5" /> },
  { group: 'trigger', category: 'trigger', subType: 'external_event', label: '外部服务事件', icon: <Radio className="w-3.5 h-3.5" /> },
  { group: 'trigger', category: 'trigger', subType: 'schedule', label: '定时调度任务', icon: <Clock className="w-3.5 h-3.5" /> },
  // 条件判定组件
  { group: 'condition', category: 'condition', subType: 'eligibility', label: '资格门槛判定', icon: <Filter className="w-3.5 h-3.5" /> },
  { group: 'condition', category: 'condition', subType: 'frequency_limit', label: '频次限制校验', icon: <Filter className="w-3.5 h-3.5" /> },
  { group: 'condition', category: 'condition', subType: 'asset_balance', label: '资产余额校验', icon: <Filter className="w-3.5 h-3.5" /> },
  { group: 'condition', category: 'condition', subType: 'time_window', label: '时间窗口校验', icon: <Filter className="w-3.5 h-3.5" /> },
  { group: 'condition', category: 'condition', subType: 'expression', label: '表达式规则过滤', icon: <Filter className="w-3.5 h-3.5" /> },
  // 通用活动执行组件
  { group: 'common_action', category: 'action', subType: 'register_activity', label: '报名活动', icon: <UserPlus className="w-3.5 h-3.5" /> },
  { group: 'common_action', category: 'action', subType: 'participate_activity', label: '参与活动', icon: <Flag className="w-3.5 h-3.5" /> },
  { group: 'common_action', category: 'action', subType: 'daily_checkin', label: '每日签到', icon: <CalendarCheck className="w-3.5 h-3.5" /> },
  { group: 'common_action', category: 'action', subType: 'join_team', label: '加入 / 切换队伍', icon: <Users className="w-3.5 h-3.5" /> },
  { group: 'common_action', category: 'action', subType: 'invite_assist', label: '邀请好友助力', icon: <Share2 className="w-3.5 h-3.5" /> },
  { group: 'common_action', category: 'action', subType: 'update_ui_state', label: '更新页面 UI / 样式', icon: <Paintbrush className="w-3.5 h-3.5" /> },
  { group: 'common_action', category: 'action', subType: 'show_toast', label: '弹出轻提示', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  // 资产与交互执行组件
  { group: 'asset_action', category: 'action', subType: 'grant_asset', label: '发放资产', icon: <Gift className="w-3.5 h-3.5" /> },
  { group: 'asset_action', category: 'action', subType: 'deduct_asset', label: '扣减资产', icon: <MinusCircle className="w-3.5 h-3.5" /> },
  { group: 'asset_action', category: 'action', subType: 'lottery_draw', label: '抽奖开奖 / 瓜分', icon: <Dices className="w-3.5 h-3.5" /> },
  { group: 'asset_action', category: 'action', subType: 'open_overlay', label: '唤起弹窗 / 抽屉', icon: <PanelRight className="w-3.5 h-3.5" /> },
  { group: 'asset_action', category: 'action', subType: 'navigate_page', label: '跳转目标页面', icon: <PanelRight className="w-3.5 h-3.5" /> },
  { group: 'asset_action', category: 'action', subType: 'update_leaderboard', label: '更新排行榜', icon: <Trophy className="w-3.5 h-3.5" /> },
  { group: 'asset_action', category: 'action', subType: 'external_reward', label: '外部权益发放', icon: <ExternalLink className="w-3.5 h-3.5" /> },
];

export const FlowOrchestrator: React.FC<FlowOrchestratorProps> = ({
  activityId,
  draft,
  activeFlowId,
  selectedNodeId,
  onSelectFlow,
  onSelectNode,
  onUpdateDraft,
  onRequestInlineAsset,
}) => {
  const triggerElements = useMemo(() => collectTriggerElements(draft), [draft]);
  const uiTargetElements = useMemo(() => collectUiTargetElements(draft), [draft]);
  const pages = useMemo(() => draft.canvases.filter((c) => c.kind === 'page'), [draft.canvases]);
  const overlays = useMemo(() => draft.canvases.filter((c) => c.kind !== 'page'), [draft.canvases]);

  const activeFlow = useMemo(
    () => draft.flows.find((f) => f.id === activeFlowId) || draft.flows[0],
    [draft.flows, activeFlowId]
  );

  const selectedNode = useMemo(
    () => activeFlow?.nodes.find((n) => n.id === selectedNodeId) || null,
    [activeFlow, selectedNodeId]
  );

  const flowDataFields = useMemo(
    () => buildFlowDataFields(activeFlow, draft, selectedNode?.id),
    [activeFlow, draft, selectedNode?.id]
  );

  const selectedNodeTypeLabel = useMemo(() => {
    if (!selectedNode) return '';
    return (
      NODE_PALETTE.find((item) => item.subType === selectedNode.subType)?.label ||
      (selectedNode.category === 'trigger'
        ? '触发组件'
        : selectedNode.category === 'condition'
        ? '条件判定组件'
        : '执行组件')
    );
  }, [selectedNode]);

  const updateFlow = (flowId: string, updater: (f: ActivityFlow) => ActivityFlow) => {
    onUpdateDraft((prev) => ({
      ...prev,
      flows: prev.flows.map((f) => (f.id === flowId ? updater(f) : f)),
    }));
  };

  const updateSelectedNode = (updater: (n: FlowNode) => FlowNode) => {
    if (!activeFlow || !selectedNode) return;
    updateFlow(activeFlow.id, (f) => ({
      ...f,
      nodes: f.nodes.map((n) => (n.id === selectedNode.id ? updater(n) : n)),
    }));
  };

  const handleAddFlow = () => {
    const newFlow: ActivityFlow = {
      id: createUid('flow'),
      name: `流程 ${draft.flows.length + 1}`,
      nodes: [],
      edges: [],
    };
    onUpdateDraft((prev) => ({
      ...prev,
      flows: [...prev.flows, newFlow],
    }));
    onSelectFlow(newFlow.id);
    onSelectNode(null);
  };

  const handleDeleteFlow = (flowId: string) => {
    if (draft.flows.length <= 1) return;
    onUpdateDraft((prev) => ({
      ...prev,
      flows: prev.flows.filter((f) => f.id !== flowId),
    }));
    const fallback = draft.flows.find((f) => f.id !== flowId);
    if (fallback) onSelectFlow(fallback.id);
    onSelectNode(null);
  };

  const handleAddNode = (
    category: FlowNodeCategory,
    subType: TriggerSubType | ConditionSubType | ActionSubType,
    label: string,
    customPos?: { x: number; y: number }
  ) => {
    if (!activeFlow) return;
    const colOffset = category === 'trigger' ? 0 : category === 'condition' ? 290 : 580;
    const sameColCount = activeFlow.nodes.filter((n) => n.category === category).length;

    const defaultConfig: FlowNode['config'] = {};
    if (subType === 'page_click' && triggerElements[0]) {
      defaultConfig.triggerElementId = triggerElements[0].elementId;
      defaultConfig.triggerCanvasId = triggerElements[0].canvasId;
    } else if (subType === 'external_event') {
      defaultConfig.eventType = 'ORDER_PAID';
      defaultConfig.expressionFilter = "event.type == 'ORDER_PAID' && event.payload.amount >= 99";
    } else if (subType === 'schedule') {
      defaultConfig.scheduleCron = '0 20 * * *';
      defaultConfig.scheduleLabel = '每日 20:00 定时开奖';
    } else if (subType === 'eligibility') {
      defaultConfig.requireRegistered = true;
    } else if (subType === 'frequency_limit') {
      defaultConfig.limitScope = 'daily';
      defaultConfig.maxCount = 3;
    } else if (subType === 'asset_balance') {
      defaultConfig.assetId = draft.assets[0]?.id || '';
      defaultConfig.metricField = 'available_balance';
      defaultConfig.operator = '>=';
      defaultConfig.threshold = 1;
    } else if (subType === 'expression') {
      defaultConfig.expression = 'user.registered == true';
    } else if (subType === 'register_activity') {
      defaultConfig.preventDuplicateRegister = true;
      defaultConfig.bonusAssetId = '';
      defaultConfig.bonusAmount = 1;
    } else if (subType === 'participate_activity') {
      defaultConfig.autoRegisterOnParticipate = false;
      defaultConfig.participateTag = '常规参与';
      defaultConfig.costAssetId = '';
      defaultConfig.costAmount = 1;
      defaultConfig.bonusAssetId = '';
      defaultConfig.bonusAmount = 1;
    } else if (subType === 'daily_checkin') {
      defaultConfig.bonusAssetId = draft.assets[0]?.id || '';
      defaultConfig.bonusAmount = 10;
    } else if (subType === 'join_team') {
      defaultConfig.targetTeamName = '逐光队';
      defaultConfig.allowSwitchTeam = true;
    } else if (subType === 'invite_assist') {
      defaultConfig.assistMaxCount = 5;
      defaultConfig.bonusAssetId = draft.assets[0]?.id || '';
      defaultConfig.bonusAmount = 10;
    } else if (subType === 'show_toast') {
      defaultConfig.toastText = '操作成功';
      defaultConfig.toastLevel = 'success';
    } else if (subType === 'update_ui_state') {
      defaultConfig.uiTargetElementId = uiTargetElements[0]?.elementId || '';
      defaultConfig.uiTargetCanvasId = uiTargetElements[0]?.canvasId || '';
      defaultConfig.uiVisibility = 'keep';
      defaultConfig.uiDisabled = 'keep';
      defaultConfig.uiTextTemplate = '';
      defaultConfig.uiAnimation = 'none';
    } else if (subType === 'grant_asset' || subType === 'deduct_asset') {
      defaultConfig.assetId = draft.assets[0]?.id || '';
      defaultConfig.amount = 10;
    } else if (subType === 'lottery_draw') {
      defaultConfig.lotteryMode = 'weighted_draw';
      defaultConfig.weightRules = [];
      defaultConfig.prizes = [
        { id: createUid('prz'), name: '一等奖', amount: 1, baseWeight: 10 },
        { id: createUid('prz'), name: '参与奖', amount: 1, baseWeight: 90 },
      ];
      defaultConfig.poolTotalAmount = 1000;
      defaultConfig.splitStrategy = 'equal';
      defaultConfig.winningTeam = '逐光队';
    } else if (subType === 'open_overlay') {
      defaultConfig.targetCanvasId = overlays[0]?.id || '';
    } else if (subType === 'navigate_page') {
      defaultConfig.targetCanvasId = pages[0]?.id || '';
    } else if (subType === 'update_leaderboard') {
      defaultConfig.assetId = draft.assets[0]?.id || '';
      defaultConfig.metricField = 'total_earned';
      defaultConfig.amount = 10;
    } else if (subType === 'external_reward') {
      defaultConfig.rewardAssetId =
        draft.assets.find((a) => a.category === 'external_reward')?.id || draft.assets[0]?.id || '';
      defaultConfig.rewardAmount = 1;
    }

    const node: FlowNode = {
      id: createUid('node'),
      category,
      subType,
      title: label,
      x: customPos ? customPos.x : 40 + colOffset,
      y: customPos ? customPos.y : 40 + sameColCount * 124,
      config: defaultConfig,
    };

    updateFlow(activeFlow.id, (f) => ({
      ...f,
      nodes: [...f.nodes, node],
    }));
    onSelectNode(node.id);
  };

  const handleConnect = (
    sourceId: string,
    targetId: string,
    branch: 'default' | 'true' | 'false'
  ) => {
    if (!activeFlow || sourceId === targetId) return;
    const targetNode = activeFlow.nodes.find((n) => n.id === targetId);
    if (!targetNode || targetNode.category === 'trigger') return;
    const exists = activeFlow.edges.some(
      (e) => e.source === sourceId && e.target === targetId && e.branch === branch
    );
    if (exists) return;
    updateFlow(activeFlow.id, (f) => ({
      ...f,
      edges: [...f.edges, { id: createUid('edge'), source: sourceId, target: targetId, branch }],
    }));
  };

  const handleDeleteNode = (nodeId: string) => {
    if (!activeFlow) return;
    updateFlow(activeFlow.id, (f) => ({
      ...f,
      nodes: f.nodes.filter((n) => n.id !== nodeId),
      edges: f.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
    }));
    if (selectedNodeId === nodeId) onSelectNode(null);
  };

  const handleDuplicateNode = (nodeId: string) => {
    if (!activeFlow) return;
    const src = activeFlow.nodes.find((n) => n.id === nodeId);
    if (!src) return;
    const cloned: FlowNode = {
      ...JSON.parse(JSON.stringify(src)),
      id: createUid('node'),
      title: `${src.title}（副本）`,
      x: src.x + 36,
      y: src.y + 36,
    };
    updateFlow(activeFlow.id, (f) => ({
      ...f,
      nodes: [...f.nodes, cloned],
    }));
    onSelectNode(cloned.id);
  };

  const handleDisconnectNode = (nodeId: string) => {
    if (!activeFlow) return;
    updateFlow(activeFlow.id, (f) => ({
      ...f,
      edges: f.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
    }));
  };

  // One-click Flow Node Data Variable Inserter
  const renderVariableInserter = (onInsert: (token: string) => void) => {
    const otherNodes = (activeFlow?.nodes || []).filter((n) => n.id !== selectedNode?.id);
    const getNodeDefaultField = (node: FlowNode) => {
      if (node.subType === 'lottery_draw') return { field: 'wonPrize', label: '中奖奖项' };
      if (node.subType === 'update_leaderboard') return { field: 'rank', label: '当前排名' };
      if (node.subType === 'grant_asset' || node.subType === 'deduct_asset')
        return { field: 'delta', label: '变动值' };
      return { field: 'message', label: '执行结果' };
    };

    return (
      <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2">
        <div className="text-[11px] font-medium text-[#475569]">点击插入流程节点与上下文数据</div>

        {/* Last & User State Variables */}
        <div className="flex flex-wrap gap-1">
          {[
            { label: '上一步结果', token: '{{last.message}}' },
            { label: '抽中奖项', token: '{{last.wonPrize}}' },
            { label: '报名状态', token: '{{user.registeredText}}' },
            { label: '参与次数', token: '{{user.participationCount}}' },
            { label: '连签天数', token: '{{user.checkinStreak}}' },
            { label: '助力次数', token: '{{user.assistCount}}' },
            { label: '所在队伍', token: '{{user.teamName}}' },
          ].map((item) => (
            <button
              key={item.token}
              type="button"
              onClick={() => onInsert(item.token)}
              className="px-1.5 py-0.5 text-[11px] bg-white border border-[#E2E8F0] hover:border-[#2563EB] hover:text-[#2563EB] rounded text-[#334155] cursor-pointer"
            >
              +{item.label}
            </button>
          ))}
        </div>

        {/* Specific Upstream Nodes in Current Flow */}
        {otherNodes.length > 0 && (
          <div className="pt-1.5 border-t border-[#E2E8F0]/70 space-y-1">
            <div className="text-[10px] text-[#64748B]">引用本流程指定节点输出</div>
            <div className="flex flex-wrap gap-1">
              {otherNodes.map((n) => {
                const { field, label } = getNodeDefaultField(n);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onInsert(`{{node:${n.id}.${field}}}`)}
                    title={`插入节点「${n.title}」的${label}`}
                    className="px-1.5 py-0.5 text-[11px] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded text-[#1D4ED8] max-w-full truncate cursor-pointer"
                  >
                    {n.title}·{label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Asset Balances */}
        {draft.assets.length > 0 && (
          <div className="pt-1.5 border-t border-[#E2E8F0]/70 space-y-1">
            <div className="text-[10px] text-[#64748B]">引用实时资产余额</div>
            <div className="flex flex-wrap gap-1">
              {draft.assets.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onInsert(`{{asset:${a.id}:available_balance}}`)}
                  className="px-1.5 py-0.5 text-[11px] bg-white border border-[#E2E8F0] hover:border-[#0F766E] hover:text-[#0F766E] rounded text-[#334155] cursor-pointer"
                >
                  +{a.name}余额
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Asset Dropdown with Inline "+ 新建资产" (US-3.2 — no upfront asset page!)
  const renderAssetDropdown = (
    value: string | undefined,
    onChange: (assetId: string) => void,
    placeholder = '选择资产...'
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
      <option value="">{placeholder}</option>
      {draft.assets.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}（{a.category === 'numeric' ? '数值' : a.category === 'quota' ? '资格' : '外部权益'}）
        </option>
      ))}
      <option value="__create_new__">+ 新建资产...</option>
    </select>
  );

  return (
    <div className="h-full flex flex-col bg-[#F8FAFC]">
      {/* Multi-Flow Tabs Bar */}
      <div className="px-4 py-2 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {draft.flows.map((f) => {
            const active = activeFlow?.id === f.id;
            return (
              <div
                key={f.id}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectFlow(f.id);
                    onSelectNode(null);
                  }}
                  className="cursor-pointer"
                >
                  {f.name}
                </button>
                {draft.flows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteFlow(f.id)}
                    className="text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleAddFlow}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF] rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            新建流程
          </button>
        </div>

        <span className="text-xs text-[#64748B] hidden md:inline">
          右键节点/画布打开快捷菜单 · Del 删除 · Ctrl+D 复制 · 方向键微调
        </span>
      </div>

      {/* Main 3-Column Flow Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Palette */}
        <aside className="w-56 shrink-0 bg-white border-r border-[#E2E8F0] overflow-y-auto p-3 space-y-4">
          {(
            [
              { group: 'trigger', title: '触发时机（流程起点）', accent: 'text-[#2563EB]' },
              { group: 'condition', title: '条件判定（双分支）', accent: 'text-[#D97706]' },
              { group: 'common_action', title: '通用活动执行组件', accent: 'text-[#0F766E]' },
              { group: 'asset_action', title: '资产与交互组件', accent: 'text-[#0F766E]' },
            ] as const
          ).map((sec) => (
            <div key={sec.group}>
              <div className={`text-[11px] font-semibold mb-1.5 ${sec.accent}`}>{sec.title}</div>
              <div className="space-y-1">
                {NODE_PALETTE.filter((n) => n.group === sec.group).map((item) => (
                  <button
                    key={item.subType}
                    type="button"
                    onClick={() => handleAddNode(item.category, item.subType, item.label)}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A] border border-[#E2E8F0]/70 hover:border-[#CBD5E1] rounded-lg text-left transition-colors cursor-pointer"
                  >
                    <span className={sec.accent}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </aside>

        {/* Center Draggable Flow Canvas */}
        <main className="flex-1 min-w-0 h-full">
          {activeFlow && (
            <FlowCanvasViewport
              flow={activeFlow}
              editable
              selectedNodeId={selectedNodeId}
              onSelectNode={onSelectNode}
              onMoveNode={(nodeId, x, y) =>
                updateFlow(activeFlow.id, (f) => ({
                  ...f,
                  nodes: f.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
                }))
              }
              onConnectNodes={handleConnect}
              onDeleteEdge={(edgeId) =>
                updateFlow(activeFlow.id, (f) => ({
                  ...f,
                  edges: f.edges.filter((e) => e.id !== edgeId),
                }))
              }
              onDeleteNode={handleDeleteNode}
              onDuplicateNode={handleDuplicateNode}
              onDisconnectNode={handleDisconnectNode}
              onQuickAddNode={(category, subType, label, x, y) =>
                handleAddNode(category, subType, label, { x, y })
              }
            />
          )}
        </main>

        {/* Right Node Inspector */}
        <aside className="w-84 shrink-0 bg-white border-l border-[#E2E8F0] overflow-y-auto p-4 space-y-4">
          {selectedNode ? (
            <>
              <div className="flex items-center justify-between pb-2.5 border-b border-[#E2E8F0]">
                <div>
                  <h3 className="text-xs font-semibold text-[#0F172A]">组件参数配置</h3>
                  <p className="text-[11px] text-[#64748B]">{selectedNodeTypeLabel}</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDuplicateNode(selectedNode.id)}
                    title="复制节点 (Ctrl+D)"
                    className="inline-flex items-center gap-1 text-xs text-[#475569] hover:text-[#2563EB] cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    复制
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteNode(selectedNode.id)}
                    title="删除节点 (Del)"
                    className="text-xs text-[#DC2626] hover:underline cursor-pointer"
                  >
                    删除
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#475569] mb-1">节点名称</label>
                <input
                  type="text"
                  value={selectedNode.title}
                  onChange={(e) =>
                    updateSelectedNode((n) => ({ ...n, title: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {/* TRIGGER: page_click */}
              {selectedNode.subType === 'page_click' && (() => {
                const currentElId = selectedNode.config.triggerElementId || '';
                const isOrphaned =
                  Boolean(currentElId) &&
                  !triggerElements.some((t) => t.elementId === currentElId);
                return (
                  <div className="space-y-2.5">
                    <label className="block text-xs text-[#475569]">
                      选择页面触发按钮 / 海报热区
                    </label>
                    <select
                      value={isOrphaned ? '' : currentElId}
                      onChange={(e) => {
                        const opt = triggerElements.find((t) => t.elementId === e.target.value);
                        updateSelectedNode((n) => ({
                          ...n,
                          config: {
                            ...n.config,
                            triggerElementId: e.target.value || undefined,
                            triggerCanvasId: opt?.canvasId,
                          },
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    >
                      <option value="">请选择已注册的页面触发点...</option>
                      {triggerElements.map((el) => (
                        <option key={el.elementId} value={el.elementId}>
                          [{el.canvasName}] {el.label}
                        </option>
                      ))}
                    </select>
                    {isOrphaned && (
                      <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg space-y-1.5">
                        <p className="text-[11px] text-[#92400E] leading-relaxed">
                          原绑定的 UI 元素已删除或取消触发，当前流程已完整保留。你可以直接从上方重新选择页面元素，或在「页面设计」中可视化绑定。
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: {
                                ...n.config,
                                triggerElementId: undefined,
                                triggerCanvasId: undefined,
                              },
                            }))
                          }
                          className="text-[11px] font-medium text-[#B45309] hover:underline cursor-pointer"
                        >
                          清除旧绑定引用
                        </button>
                      </div>
                    )}
                    {triggerElements.length === 0 && !isOrphaned && (
                      <p className="text-[11px] text-[#D97706]">
                        提示：请先在「页面设计」添加交互按钮或海报热区，并将点击动作设为「触发后端流程」。
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* TRIGGER: external_event */}
              {selectedNode.subType === 'external_event' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">外部事件类型（eventType）</label>
                    <input
                      type="text"
                      value={selectedNode.config.eventType || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, eventType: e.target.value },
                        }))
                      }
                      placeholder="例如：ORDER_PAID / FRIEND_INVITED"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">
                      轻量级表达式过滤（CEL / QLExpress 语法）
                    </label>
                    <textarea
                      rows={2}
                      value={selectedNode.config.expressionFilter || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, expressionFilter: e.target.value },
                        }))
                      }
                      placeholder="event.type == 'ORDER_PAID' && event.payload.amount >= 99"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                    <p className="text-[11px] text-[#64748B] mt-1">
                      系统自动基于 bizId 执行严格幂等去重。
                    </p>
                  </div>
                </div>
              )}

              {/* TRIGGER: schedule */}
              {selectedNode.subType === 'schedule' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">调度说明</label>
                    <input
                      type="text"
                      value={selectedNode.config.scheduleLabel || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, scheduleLabel: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">Cron 表达式</label>
                    <input
                      type="text"
                      value={selectedNode.config.scheduleCron || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, scheduleCron: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* CONDITION: eligibility */}
              {selectedNode.subType === 'eligibility' && (
                <div className="space-y-2">
                  <label className="block text-xs text-[#475569]">资格判定条件</label>
                  <select
                    value={selectedNode.config.requireRegistered !== false ? 'registered' : 'new'}
                    onChange={(e) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: { ...n.config, requireRegistered: e.target.value === 'registered' },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                  >
                    <option value="registered">要求当前用户已报名</option>
                    <option value="new">要求当前用户为未报名新用户</option>
                  </select>
                </div>
              )}

              {/* CONDITION: frequency_limit */}
              {selectedNode.subType === 'frequency_limit' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">统计周期</label>
                    <select
                      value={selectedNode.config.limitScope || 'daily'}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: {
                            ...n.config,
                            limitScope: e.target.value as 'daily' | 'total',
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    >
                      <option value="daily">每日上限</option>
                      <option value="total">活动总计上限</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">最大次数</label>
                    <input
                      type="number"
                      min={1}
                      value={selectedNode.config.maxCount ?? 1}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, maxCount: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* CONDITION: time_window */}
              {selectedNode.subType === 'time_window' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">开始时间</label>
                    <input
                      type="datetime-local"
                      value={selectedNode.config.startTime || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, startTime: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">结束时间</label>
                    <input
                      type="datetime-local"
                      value={selectedNode.config.endTime || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, endTime: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* CONDITION: asset_balance */}
              {selectedNode.subType === 'asset_balance' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">校验资产（支持就地新建）</label>
                    {renderAssetDropdown(selectedNode.config.assetId, (assetId) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: { ...n.config, assetId },
                      }))
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">账本取值口径</label>
                    <select
                      value={selectedNode.config.metricField || 'available_balance'}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: {
                            ...n.config,
                            metricField: e.target.value as LedgerMetricField,
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    >
                      <option value="available_balance">当前可用余额</option>
                      <option value="total_earned">累计获得总量</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={selectedNode.config.operator || '>='}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: {
                            ...n.config,
                            operator: e.target.value as '>=' | '>' | '==' | '<=',
                          },
                        }))
                      }
                      className="px-2 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    >
                      <option value=">=">大于等于</option>
                      <option value=">">大于</option>
                      <option value="==">等于</option>
                      <option value="<=">小于等于</option>
                    </select>
                    <input
                      type="number"
                      value={selectedNode.config.threshold ?? 1}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, threshold: Number(e.target.value) },
                        }))
                      }
                      className="px-2 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* CONDITION: expression (Pure Chinese Flow-Wide Condition Builder) */}
              {selectedNode.subType === 'expression' && (
                <div className="space-y-2.5">
                  <ChineseConditionBuilder
                    title="全流程数据判定条件"
                    description="可选取当前流程中任意节点产出数据、用户状态、活动资产余额及事件参数进行组合判定。"
                    rules={selectedNode.config.conditionRules || []}
                    logic={selectedNode.config.conditionLogic || 'all'}
                    fields={flowDataFields}
                    emptyText="点击右上角「添加条件」选择全流程数据进行判定。"
                    onChange={(rules, logic) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: {
                          ...n.config,
                          conditionRules: rules,
                          conditionLogic: logic,
                        },
                      }))
                    }
                  />
                  {selectedNode.config.expression &&
                    (!selectedNode.config.conditionRules ||
                      selectedNode.config.conditionRules.length === 0) && (
                      <div className="p-2 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[11px] text-[#92400E] flex items-center justify-between gap-2">
                        <span>已兼容旧版条件规则，添加上方可视化条件后将自动替换。</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: { ...n.config, expression: undefined },
                            }))
                          }
                          className="shrink-0 underline cursor-pointer"
                        >
                          清除旧规则
                        </button>
                      </div>
                    )}
                </div>
              )}

              {/* ACTION: register_activity */}
              {selectedNode.subType === 'register_activity' && (
                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedNode.config.preventDuplicateRegister !== false}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, preventDuplicateRegister: e.target.checked },
                        }))
                      }
                      className="rounded border-[#CBD5E1]"
                    />
                    已报名用户自动拦截（防止重复报名）
                  </label>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">
                      报名成功附赠资产（可选，支持就地新建）
                    </label>
                    {renderAssetDropdown(
                      selectedNode.config.bonusAssetId,
                      (assetId) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, bonusAssetId: assetId },
                        })),
                      '不附赠资产'
                    )}
                  </div>
                  {selectedNode.config.bonusAssetId && (
                    <div>
                      <label className="block text-xs text-[#475569] mb-1">附赠数量</label>
                      <input
                        type="number"
                        min={1}
                        value={selectedNode.config.bonusAmount ?? 1}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({
                            ...n,
                            config: { ...n.config, bonusAmount: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* ACTION: participate_activity */}
              {selectedNode.subType === 'participate_activity' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">参与行为标签（用于流水与记录）</label>
                    <input
                      type="text"
                      value={selectedNode.config.participateTag || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, participateTag: e.target.value },
                        }))
                      }
                      placeholder="例如：主会场打卡 / 每日任务参与"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedNode.config.autoRegisterOnParticipate)}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, autoRegisterOnParticipate: e.target.checked },
                        }))
                      }
                      className="rounded border-[#CBD5E1]"
                    />
                    未报名用户参与时自动完成报名
                  </label>
                  <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5">
                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1">
                        本次参与消耗资产（可选）
                      </label>
                      <div className="flex gap-1.5">
                        <div className="flex-1">
                          {renderAssetDropdown(
                            selectedNode.config.costAssetId,
                            (assetId) =>
                              updateSelectedNode((n) => ({
                                ...n,
                                config: { ...n.config, costAssetId: assetId },
                              })),
                            '不消耗资产'
                          )}
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={selectedNode.config.costAmount ?? 1}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: { ...n.config, costAmount: Number(e.target.value) },
                            }))
                          }
                          className="w-16 px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded-lg bg-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1">
                        本次参与奖励资产（可选）
                      </label>
                      <div className="flex gap-1.5">
                        <div className="flex-1">
                          {renderAssetDropdown(
                            selectedNode.config.bonusAssetId,
                            (assetId) =>
                              updateSelectedNode((n) => ({
                                ...n,
                                config: { ...n.config, bonusAssetId: assetId },
                              })),
                            '不发放资产'
                          )}
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={selectedNode.config.bonusAmount ?? 1}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: { ...n.config, bonusAmount: Number(e.target.value) },
                            }))
                          }
                          className="w-16 px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ACTION: daily_checkin */}
              {selectedNode.subType === 'daily_checkin' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">
                      签到奖励资产（可选，支持就地新建）
                    </label>
                    {renderAssetDropdown(
                      selectedNode.config.bonusAssetId,
                      (assetId) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, bonusAssetId: assetId },
                        })),
                      '仅记录签到，不发放资产'
                    )}
                  </div>
                  {selectedNode.config.bonusAssetId && (
                    <div>
                      <label className="block text-xs text-[#475569] mb-1">单次签到奖励数量</label>
                      <input
                        type="number"
                        min={1}
                        value={selectedNode.config.bonusAmount ?? 10}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({
                            ...n,
                            config: { ...n.config, bonusAmount: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                      />
                    </div>
                  )}
                  <p className="text-[11px] text-[#64748B]">
                    同一自然日内自动防重，签到成功后累加用户连续签到天数。
                  </p>
                </div>
              )}

              {/* ACTION: join_team */}
              {selectedNode.subType === 'join_team' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">目标队伍名称</label>
                    <input
                      type="text"
                      value={selectedNode.config.targetTeamName || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, targetTeamName: e.target.value },
                        }))
                      }
                      placeholder="例如：逐光队 / 星辰队"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedNode.config.allowSwitchTeam !== false}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, allowSwitchTeam: e.target.checked },
                        }))
                      }
                      className="rounded border-[#CBD5E1]"
                    />
                    允许已入队用户切换至新队伍
                  </label>
                </div>
              )}

              {/* ACTION: invite_assist */}
              {selectedNode.subType === 'invite_assist' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">单人助力次数上限</label>
                    <input
                      type="number"
                      min={1}
                      value={selectedNode.config.assistMaxCount ?? 5}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, assistMaxCount: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">
                      每次助力奖励资产（可选）
                    </label>
                    {renderAssetDropdown(
                      selectedNode.config.bonusAssetId,
                      (assetId) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, bonusAssetId: assetId },
                        })),
                      '不发放资产'
                    )}
                  </div>
                  {selectedNode.config.bonusAssetId && (
                    <div>
                      <label className="block text-xs text-[#475569] mb-1">单次助力发放数量</label>
                      <input
                        type="number"
                        min={1}
                        value={selectedNode.config.bonusAmount ?? 10}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({
                            ...n,
                            config: { ...n.config, bonusAmount: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* ACTION: update_ui_state */}
              {selectedNode.subType === 'update_ui_state' && (
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">
                      目标页面元素（按钮 / 文本 / 进度条 / 海报热区等）
                    </label>
                    <select
                      value={selectedNode.config.uiTargetElementId || ''}
                      onChange={(e) => {
                        const opt = uiTargetElements.find((u) => u.elementId === e.target.value);
                        updateSelectedNode((n) => ({
                          ...n,
                          config: {
                            ...n.config,
                            uiTargetElementId: e.target.value,
                            uiTargetCanvasId: opt?.canvasId,
                          },
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    >
                      <option value="">请选择要改变状态的页面元素...</option>
                      {uiTargetElements.map((el) => (
                        <option key={el.elementId} value={el.elementId}>
                          [{el.canvasName}] {el.elementTypeLabel} · {el.label}
                        </option>
                      ))}
                    </select>
                    {uiTargetElements.length === 0 && (
                      <p className="text-[11px] text-[#D97706] mt-1">
                        提示：请先在「页面设计」中添加页面元素后再选择目标组件。
                      </p>
                    )}
                  </div>

                  {/* Quick UI State Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: {
                            ...n.config,
                            uiDisabled: 'disable',
                            uiBgColor: '#94A3B8',
                            uiTextColor: '#FFFFFF',
                            uiTextTemplate: n.config.uiTextTemplate || '已完成（{{user.registeredText}}）',
                          },
                        }))
                      }
                      className="px-2 py-1 text-[11px] bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] rounded cursor-pointer"
                    >
                      预设：置灰禁用
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: {
                            ...n.config,
                            uiDisabled: 'enable',
                            uiBgColor: '#16A34A',
                            uiTextColor: '#FFFFFF',
                            uiAnimation: 'pulse',
                          },
                        }))
                      }
                      className="px-2 py-1 text-[11px] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#15803D] rounded cursor-pointer"
                    >
                      预设：成功高亮
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: {
                            ...n.config,
                            uiVisibility: 'hide',
                          },
                        }))
                      }
                      className="px-2 py-1 text-[11px] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] rounded cursor-pointer"
                    >
                      预设：隐藏元素
                    </button>
                  </div>

                  {/* Visibility & Disabled State */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-[#475569] mb-1">显隐状态</label>
                      <select
                        value={selectedNode.config.uiVisibility || 'keep'}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({
                            ...n,
                            config: {
                              ...n.config,
                              uiVisibility: e.target.value as 'keep' | 'show' | 'hide',
                            },
                          }))
                        }
                        className="w-full px-2 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                      >
                        <option value="keep">保持不变</option>
                        <option value="show">显示元素</option>
                        <option value="hide">隐藏元素</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#475569] mb-1">按钮交互态</label>
                      <select
                        value={selectedNode.config.uiDisabled || 'keep'}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({
                            ...n,
                            config: {
                              ...n.config,
                              uiDisabled: e.target.value as 'keep' | 'enable' | 'disable',
                            },
                          }))
                        }
                        className="w-full px-2 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                      >
                        <option value="keep">保持不变</option>
                        <option value="enable">启用可点</option>
                        <option value="disable">禁用不可点</option>
                      </select>
                    </div>
                  </div>

                  {/* Dynamic Text Using Flow Node Data */}
                  <div className="space-y-2">
                    <label className="block text-xs text-[#475569]">
                      动态文案（留空则不改文案，支持插入节点数据）
                    </label>
                    <textarea
                      rows={2}
                      value={selectedNode.config.uiTextTemplate || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, uiTextTemplate: e.target.value },
                        }))
                      }
                      placeholder="例如：已报名 · 累计参与 {{user.participationCount}} 次"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
                    />
                    {renderVariableInserter((token) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: {
                          ...n.config,
                          uiTextTemplate: `${n.config.uiTextTemplate || ''}${token}`,
                        },
                      }))
                    )}
                  </div>

                  {/* Visual Style Overrides */}
                  <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5">
                    <div className="text-xs font-semibold text-[#0F172A]">动态样式变更（可选）</div>

                    {(
                      [
                        { key: 'uiBgColor', label: '背景 / 进度条色', fallback: '#2563EB' },
                        { key: 'uiTextColor', label: '文字颜色', fallback: '#FFFFFF' },
                        { key: 'uiBorderColor', label: '边框高亮色', fallback: '#16A34A' },
                      ] as const
                    ).map((item) => {
                      const val = selectedNode.config[item.key] || '';
                      return (
                        <div key={item.key} className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#475569] shrink-0">{item.label}</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={val || item.fallback}
                              onChange={(e) =>
                                updateSelectedNode((n) => ({
                                  ...n,
                                  config: { ...n.config, [item.key]: e.target.value },
                                }))
                              }
                              className="w-6 h-6 rounded border border-[#E2E8F0] bg-white cursor-pointer"
                            />
                            <input
                              type="text"
                              value={val}
                              placeholder="保持原色"
                              onChange={(e) =>
                                updateSelectedNode((n) => ({
                                  ...n,
                                  config: { ...n.config, [item.key]: e.target.value },
                                }))
                              }
                              className="w-20 px-1.5 py-1 text-[11px] font-mono bg-white border border-[#E2E8F0] rounded"
                            />
                            {val && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSelectedNode((n) => ({
                                    ...n,
                                    config: { ...n.config, [item.key]: '' },
                                  }))
                                }
                                className="text-[10px] text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                              >
                                清除
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#475569]">透明度</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0.2}
                          max={1}
                          step={0.1}
                          value={selectedNode.config.uiOpacity ?? 1}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: { ...n.config, uiOpacity: Number(e.target.value) },
                            }))
                          }
                          className="w-24"
                        />
                        <span className="text-[11px] font-mono text-[#475569] w-9 text-right ae-tabular">
                          {Math.round((selectedNode.config.uiOpacity ?? 1) * 100)}%
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#475569]">触发反馈动效</span>
                      <select
                        value={selectedNode.config.uiAnimation || 'none'}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({
                            ...n,
                            config: {
                              ...n.config,
                              uiAnimation: e.target.value as 'none' | 'pulse' | 'bounce' | 'shake',
                            },
                          }))
                        }
                        className="px-2 py-1 text-[11px] bg-white border border-[#E2E8F0] rounded"
                      >
                        <option value="none">无动效</option>
                        <option value="pulse">脉冲强调</option>
                        <option value="bounce">轻弹跳</option>
                        <option value="shake">提示抖动</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* ACTION: show_toast */}
              {selectedNode.subType === 'show_toast' && (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <label className="block text-xs text-[#475569]">提示文案（支持引用节点数据）</label>
                    <input
                      type="text"
                      value={selectedNode.config.toastText || ''}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, toastText: e.target.value },
                        }))
                      }
                      placeholder="例如：恭喜！{{last.message}}"
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    />
                    {renderVariableInserter((token) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: {
                          ...n.config,
                          toastText: `${n.config.toastText || ''}${token}`,
                        },
                      }))
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">提示级别</label>
                    <select
                      value={selectedNode.config.toastLevel || 'success'}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: {
                            ...n.config,
                            toastLevel: e.target.value as 'success' | 'info' | 'error',
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                    >
                      <option value="success">成功提示</option>
                      <option value="info">普通信息</option>
                      <option value="error">警告 / 失败提示</option>
                    </select>
                  </div>
                </div>
              )}

              {/* ACTION: grant_asset / deduct_asset */}
              {(selectedNode.subType === 'grant_asset' ||
                selectedNode.subType === 'deduct_asset') && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">
                      目标资产（下拉底部支持「+ 新建资产」）
                    </label>
                    {renderAssetDropdown(selectedNode.config.assetId, (assetId) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: { ...n.config, assetId },
                      }))
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">
                      {selectedNode.subType === 'grant_asset' ? '发放数量' : '扣减数量'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={selectedNode.config.amount ?? 1}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, amount: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                </div>
              )}

              {/* ACTION: lottery_draw (US-3.3 Multi-Asset Probability Weight Decoupling) */}
              {selectedNode.subType === 'lottery_draw' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1.5">
                      开奖结算模式
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                      {(
                        [
                          { id: 'weighted_draw', label: '加权随机抽签' },
                          { id: 'team_pool_split', label: '队伍瓜分奖池' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: { ...n.config, lotteryMode: m.id },
                            }))
                          }
                          className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                            (selectedNode.config.lotteryMode || 'weighted_draw') === m.id
                              ? 'bg-white text-[#0F172A] shadow-xs'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Independent Threshold & Cost */}
                  <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5">
                    <div className="text-xs font-semibold text-[#0F172A]">门槛与消耗（独立配置）</div>
                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1">
                        参与前置门槛资产（可选）
                      </label>
                      <div className="flex gap-1.5">
                        <div className="flex-1">
                          {renderAssetDropdown(
                            selectedNode.config.requireAssetId,
                            (assetId) =>
                              updateSelectedNode((n) => ({
                                ...n,
                                config: { ...n.config, requireAssetId: assetId },
                              })),
                            '无门槛'
                          )}
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={selectedNode.config.requireAssetMin ?? 0}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: { ...n.config, requireAssetMin: Number(e.target.value) },
                            }))
                          }
                          className="w-16 px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1">
                        每次抽奖消耗资产（可选）
                      </label>
                      <div className="flex gap-1.5">
                        <div className="flex-1">
                          {renderAssetDropdown(
                            selectedNode.config.costAssetId,
                            (assetId) =>
                              updateSelectedNode((n) => ({
                                ...n,
                                config: { ...n.config, costAssetId: assetId },
                              })),
                            '不消耗资产'
                          )}
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={selectedNode.config.costAmount ?? 1}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: { ...n.config, costAmount: Number(e.target.value) },
                            }))
                          }
                          className="w-16 px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {(selectedNode.config.lotteryMode || 'weighted_draw') === 'weighted_draw' ? (
                    <>
                      {/* Multi-Asset Probability Weight Rules */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#0F172A]">
                            多资产概率权重规则
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const newRule: LotteryWeightRule = {
                                id: createUid('wr'),
                                assetId: draft.assets[0]?.id || '',
                                multiplier: 2,
                                maxContribution: 200,
                                metricField: 'available_balance',
                              };
                              updateSelectedNode((n) => ({
                                ...n,
                                config: {
                                  ...n.config,
                                  weightRules: [...(n.config.weightRules || []), newRule],
                                },
                              }));
                            }}
                            className="inline-flex items-center gap-1 text-xs text-[#2563EB] hover:underline cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            添加规则
                          </button>
                        </div>

                        {(selectedNode.config.weightRules || []).length === 0 ? (
                          <p className="text-[11px] text-[#64748B]">
                            可关联 1 个或多个虚拟资产，并在每条规则中独立指定消耗是否影响概率。
                          </p>
                        ) : (
                          (selectedNode.config.weightRules || []).map((rule) => (
                            <div
                              key={rule.id}
                              className="p-2.5 border border-[#E2E8F0] rounded-lg space-y-2 bg-white"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex-1">
                                  {renderAssetDropdown(rule.assetId, (assetId) =>
                                    updateSelectedNode((n) => ({
                                      ...n,
                                      config: {
                                        ...n.config,
                                        weightRules: (n.config.weightRules || []).map((r) =>
                                          r.id === rule.id ? { ...r, assetId } : r
                                        ),
                                      },
                                    }))
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSelectedNode((n) => ({
                                      ...n,
                                      config: {
                                        ...n.config,
                                        weightRules: (n.config.weightRules || []).filter(
                                          (r) => r.id !== rule.id
                                        ),
                                      },
                                    }))
                                  }
                                  className="text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] text-[#64748B]">
                                    每点增加权重
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step={0.5}
                                    value={rule.multiplier}
                                    onChange={(e) =>
                                      updateSelectedNode((n) => ({
                                        ...n,
                                        config: {
                                          ...n.config,
                                          weightRules: (n.config.weightRules || []).map((r) =>
                                            r.id === rule.id
                                              ? { ...r, multiplier: Number(e.target.value) }
                                              : r
                                          ),
                                        },
                                      }))
                                    }
                                    className="w-full px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] text-[#64748B]">
                                    权重贡献上限
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    value={rule.maxContribution}
                                    onChange={(e) =>
                                      updateSelectedNode((n) => ({
                                        ...n,
                                        config: {
                                          ...n.config,
                                          weightRules: (n.config.weightRules || []).map((r) =>
                                            r.id === rule.id
                                              ? { ...r, maxContribution: Number(e.target.value) }
                                              : r
                                          ),
                                        },
                                      }))
                                    }
                                    className="w-full px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[10px] text-[#64748B] mb-1">
                                  账本取值口径（由抽奖组件独立控制）
                                </label>
                                <select
                                  value={rule.metricField}
                                  onChange={(e) =>
                                    updateSelectedNode((n) => ({
                                      ...n,
                                      config: {
                                        ...n.config,
                                        weightRules: (n.config.weightRules || []).map((r) =>
                                          r.id === rule.id
                                            ? {
                                                ...r,
                                                metricField: e.target.value as LedgerMetricField,
                                              }
                                            : r
                                        ),
                                      },
                                    }))
                                  }
                                  className="w-full px-2 py-1 text-[11px] border border-[#E2E8F0] rounded bg-[#F8FAFC]"
                                >
                                  <option value="available_balance">
                                    当前可用余额（消耗会降低中奖概率）
                                  </option>
                                  <option value="total_earned">
                                    累计获得总量（消耗不影响中奖概率）
                                  </option>
                                </select>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Prizes Configuration */}
                      <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#0F172A]">奖项池配置</span>
                          <button
                            type="button"
                            onClick={() => {
                              const p: LotteryPrize = {
                                id: createUid('prz'),
                                name: `奖项 ${(selectedNode.config.prizes || []).length + 1}`,
                                assetId: draft.assets[0]?.id || '',
                                amount: 1,
                                baseWeight: 20,
                              };
                              updateSelectedNode((n) => ({
                                ...n,
                                config: {
                                  ...n.config,
                                  prizes: [...(n.config.prizes || []), p],
                                },
                              }));
                            }}
                            className="inline-flex items-center gap-1 text-xs text-[#2563EB] hover:underline cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            新增奖项
                          </button>
                        </div>

                        {(selectedNode.config.prizes || []).map((prize) => (
                          <div
                            key={prize.id}
                            className="p-2.5 border border-[#E2E8F0] rounded-lg space-y-2"
                          >
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={prize.name}
                                onChange={(e) =>
                                  updateSelectedNode((n) => ({
                                    ...n,
                                    config: {
                                      ...n.config,
                                      prizes: (n.config.prizes || []).map((p) =>
                                        p.id === prize.id ? { ...p, name: e.target.value } : p
                                      ),
                                    },
                                  }))
                                }
                                className="flex-1 px-2 py-1 text-xs border border-[#E2E8F0] rounded"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateSelectedNode((n) => ({
                                    ...n,
                                    config: {
                                      ...n.config,
                                      prizes: (n.config.prizes || []).filter(
                                        (p) => p.id !== prize.id
                                      ),
                                    },
                                  }))
                                }
                                className="text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {renderAssetDropdown(
                              prize.assetId,
                              (assetId) =>
                                updateSelectedNode((n) => ({
                                  ...n,
                                  config: {
                                    ...n.config,
                                    prizes: (n.config.prizes || []).map((p) =>
                                      p.id === prize.id ? { ...p, assetId } : p
                                    ),
                                  },
                                })),
                              '中奖发放资产（可选）'
                            )}
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] text-[#64748B]">发放数量</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={prize.amount}
                                  onChange={(e) =>
                                    updateSelectedNode((n) => ({
                                      ...n,
                                      config: {
                                        ...n.config,
                                        prizes: (n.config.prizes || []).map((p) =>
                                          p.id === prize.id
                                            ? { ...p, amount: Number(e.target.value) }
                                            : p
                                        ),
                                      },
                                    }))
                                  }
                                  className="w-full px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-[#64748B]">基础权重</label>
                                <input
                                  type="number"
                                  min={1}
                                  value={prize.baseWeight}
                                  onChange={(e) =>
                                    updateSelectedNode((n) => ({
                                      ...n,
                                      config: {
                                        ...n.config,
                                        prizes: (n.config.prizes || []).map((p) =>
                                          p.id === prize.id
                                            ? { ...p, baseWeight: Number(e.target.value) }
                                            : p
                                        ),
                                      },
                                    }))
                                  }
                                  className="w-full px-2 py-1 text-xs font-mono border border-[#E2E8F0] rounded"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    /* Team Pool Split Mode */
                    <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">获胜队伍名称</label>
                        <input
                          type="text"
                          value={selectedNode.config.winningTeam || '逐光队'}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: { ...n.config, winningTeam: e.target.value },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">奖池发放资产</label>
                        {renderAssetDropdown(selectedNode.config.poolAssetId, (assetId) =>
                          updateSelectedNode((n) => ({
                            ...n,
                            config: { ...n.config, poolAssetId: assetId },
                          }))
                        )}
                      </div>
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">奖池总额</label>
                        <input
                          type="number"
                          min={1}
                          value={selectedNode.config.poolTotalAmount ?? 1000}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: { ...n.config, poolTotalAmount: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#475569] mb-1">瓜分策略</label>
                        <select
                          value={selectedNode.config.splitStrategy || 'equal'}
                          onChange={(e) =>
                            updateSelectedNode((n) => ({
                              ...n,
                              config: {
                                ...n.config,
                                splitStrategy: e.target.value as 'equal' | 'random_lucky',
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                        >
                          <option value="equal">平分策略（精度 2 位小数，尾差归首名）</option>
                          <option value="random_lucky">拼手气随机（二倍均值法，总和严格等于总额）</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ACTION: open_overlay */}
              {selectedNode.subType === 'open_overlay' && (
                <div>
                  <label className="block text-xs text-[#475569] mb-1">唤起独立弹窗 / 抽屉</label>
                  <select
                    value={selectedNode.config.targetCanvasId || ''}
                    onChange={(e) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: { ...n.config, targetCanvasId: e.target.value },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                  >
                    <option value="">选择目标弹窗或抽屉...</option>
                    {overlays.map((ov) => (
                      <option key={ov.id} value={ov.id}>
                        {ov.name}（{ov.kind === 'modal' ? '弹窗' : '抽屉'}）
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* ACTION: navigate_page */}
              {selectedNode.subType === 'navigate_page' && (
                <div>
                  <label className="block text-xs text-[#475569] mb-1">跳转目标页面</label>
                  <select
                    value={selectedNode.config.targetCanvasId || ''}
                    onChange={(e) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: { ...n.config, targetCanvasId: e.target.value },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-lg"
                  >
                    <option value="">选择目标页面...</option>
                    {pages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* ACTION: update_leaderboard */}
              {selectedNode.subType === 'update_leaderboard' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">关联榜单资产（可选）</label>
                    {renderAssetDropdown(
                      selectedNode.config.assetId,
                      (assetId) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, assetId },
                        })),
                      '直接累加固定分值'
                    )}
                  </div>
                  {!selectedNode.config.assetId && (
                    <div>
                      <label className="block text-xs text-[#475569] mb-1">本次增加分值</label>
                      <input
                        type="number"
                        value={selectedNode.config.amount ?? 10}
                        onChange={(e) =>
                          updateSelectedNode((n) => ({
                            ...n,
                            config: { ...n.config, amount: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* ACTION: external_reward */}
              {selectedNode.subType === 'external_reward' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">外部权益资产</label>
                    {renderAssetDropdown(selectedNode.config.rewardAssetId, (assetId) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: { ...n.config, rewardAssetId: assetId },
                      }))
                    )}
                  </div>
                  <div>
                    <label className="block text-xs text-[#475569] mb-1">发放数量</label>
                    <input
                      type="number"
                      min={1}
                      value={selectedNode.config.rewardAmount ?? 1}
                      onChange={(e) =>
                        updateSelectedNode((n) => ({
                          ...n,
                          config: { ...n.config, rewardAmount: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg"
                    />
                  </div>
                  <div className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[11px] text-[#475569] space-y-1">
                    <div className="font-medium text-[#0F172A]">外部权益发放幂等凭证</div>
                    <div className="font-mono break-all text-[#2563EB]">
                      {activityId}:&#123;bizId&#125;:&#123;userId&#125;
                    </div>
                  </div>
                </div>
              )}

              {/* Universal Execution Preconditions & Dual Outcome Routing for Every Action Component */}
              {selectedNode.category === 'action' && (
                <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
                  <ChineseConditionBuilder
                    title="执行前置条件（满足才执行）"
                    description="可使用全流程任意节点数据、用户状态与资产余额。满足条件后执行本组件并走绿色「成功」出口；不满足条件或执行出错时走红色「失败」出口。"
                    rules={selectedNode.config.preconditions || []}
                    logic={selectedNode.config.preconditionLogic || 'all'}
                    fields={flowDataFields}
                    emptyText="未配置前置条件，流转到此节点时直接执行；若执行失败仍可沿红色「失败」分支处理。"
                    onChange={(rules, logic) =>
                      updateSelectedNode((n) => ({
                        ...n,
                        config: {
                          ...n.config,
                          preconditions: rules,
                          preconditionLogic: logic,
                        },
                      }))
                    }
                  />
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] text-[#15803D]">
                      <div className="font-medium">绿色出口 · 执行成功</div>
                      <div className="text-[10px] opacity-80 mt-0.5">条件满足且执行通过</div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[11px] text-[#B91C1C]">
                      <div className="font-medium">红色出口 · 执行失败</div>
                      <div className="text-[10px] opacity-80 mt-0.5">条件不满足或执行异常</div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center">
              <p className="text-xs font-medium text-[#0F172A]">未选中任何流程组件</p>
              <p className="text-[11px] text-[#64748B] mt-1 leading-relaxed">
                在画布中点击任意节点即可配置触发源、条件规则、就地新建资产或抽奖多资产权重。
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
