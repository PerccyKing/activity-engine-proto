export type ActivityStatus = 'draft' | 'running' | 'ended';

export type AssetCategory = 'numeric' | 'quota' | 'external_reward';

export type LedgerMetricField = 'available_balance' | 'total_earned';

export interface AssetDefinition {
  id: string;
  name: string;
  category: AssetCategory;
  unit: string;
  totalStock: number | null; // null means unlimited
  issuedCount: number;
  perUserLimit: number | null; // null means unlimited
  externalCode?: string; // for external_reward
  createdAt: string;
}

export type CanvasKind = 'page' | 'modal' | 'drawer';

export type ButtonActionType = 'none' | 'navigate_page' | 'open_overlay' | 'trigger_flow';

export interface InteractionConfig {
  actionType: ButtonActionType;
  targetCanvasId?: string; // for navigate_page or open_overlay
  triggerLabel?: string; // human label registered into flow trigger list
}

export interface BlockStyle {
  paddingY: number;
  paddingX: number;
  borderRadius: number;
  backgroundColor: string;
  textColor: string;
  fontSize: number;
  textAlign: 'left' | 'center' | 'right';
}

export type PosterOverlayKind = 'hotspot' | 'image_button' | 'live_badge';

export interface PosterOverlay {
  id: string;
  kind: PosterOverlayKind;
  label: string;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  w: number; // percentage 5-100
  h: number; // percentage 4-100
  zIndex: number;
  imageUrl?: string;
  backgroundColor?: string;
  textColor?: string;
  borderRadius?: number;
  // For live_badge
  assetId?: string;
  metricField?: LedgerMetricField;
  prefixText?: string;
  suffixText?: string;
  // For hotspot & image_button
  interaction: InteractionConfig;
}

export type BlockType =
  | 'heading'
  | 'paragraph'
  | 'rich_text'
  | 'divider'
  | 'columns'
  | 'image'
  | 'dynamic_metric'
  | 'progress_bar'
  | 'action_button'
  | 'repeater'
  | 'poster';

export interface BlockLayout {
  x: number; // percentage 0-100
  y: number; // pixels >= 0
  w: number; // percentage 10-100
  h: number; // pixels >= 28
  zIndex: number;
}

export interface PageBlock {
  id: string;
  type: BlockType;
  layout?: BlockLayout;
  style: BlockStyle;
  // Heading / Paragraph / Rich Text (supports {{asset:assetId:available_balance}} or {{asset:assetId:total_earned}})
  text?: string;
  richHtml?: string;
  level?: 1 | 2 | 3;
  // Columns
  leftTitle?: string;
  leftBody?: string;
  rightTitle?: string;
  rightBody?: string;
  // Image / Poster
  imageUrl?: string;
  imageAlt?: string;
  posterHeight?: number; // px baseline
  overlays?: PosterOverlay[];
  // Dynamic metric
  metricLabel?: string;
  assetId?: string;
  metricField?: LedgerMetricField;
  // Progress bar
  progressTitle?: string;
  progressTarget?: number;
  progressColor?: string;
  // Action button
  buttonText?: string;
  buttonBgColor?: string;
  buttonTextColor?: string;
  buttonImageUrl?: string;
  buttonImageFit?: 'contain' | 'cover' | 'fill';
  interaction?: InteractionConfig;
  // Repeater list container
  repeaterSource?: 'leaderboard' | 'tasks' | 'teams';
  repeaterTitle?: string;
  repeaterItemBg?: string;
  repeaterShowRank?: boolean;
  repeaterScoreLabel?: string;
  repeaterPrimaryField?: 'nickname' | 'teamName' | 'taskName';
  repeaterScoreAssetId?: string;
}

export interface ActivityCanvas {
  id: string;
  name: string;
  kind: CanvasKind;
  isDefault?: boolean;
  desktopLayout: 'centered' | 'full';
  backgroundColor: string;
  backgroundImageUrl?: string;
  topologyPos: { x: number; y: number };
  blocks: PageBlock[];
}

export type FlowNodeCategory = 'trigger' | 'condition' | 'action';

export type TriggerSubType = 'page_click' | 'external_event' | 'schedule';

export type ConditionSubType =
  | 'eligibility'
  | 'frequency_limit'
  | 'time_window'
  | 'asset_balance'
  | 'expression';

export type ActionSubType =
  | 'register_activity'
  | 'participate_activity'
  | 'daily_checkin'
  | 'join_team'
  | 'invite_assist'
  | 'grant_asset'
  | 'deduct_asset'
  | 'lottery_draw'
  | 'open_overlay'
  | 'navigate_page'
  | 'update_leaderboard'
  | 'external_reward'
  | 'show_toast'
  | 'update_ui_state';

export interface LotteryWeightRule {
  id: string;
  assetId: string;
  multiplier: number;
  maxContribution: number;
  metricField: LedgerMetricField; // explicitly controlled inside lottery component
}

export interface LotteryPrize {
  id: string;
  name: string;
  assetId?: string;
  amount: number;
  baseWeight: number;
}

export type ConditionOperator =
  | 'eq'
  | 'neq'
  | 'gte'
  | 'gt'
  | 'lte'
  | 'lt'
  | 'contains';

export interface ConditionRule {
  id: string;
  fieldKey: string; // semantic key resolved through Chinese flow data catalog
  operator: ConditionOperator;
  value: string;
}

export interface FlowNodeConfig {
  // Trigger: page_click
  triggerElementId?: string; // blockId or overlayId
  triggerCanvasId?: string;
  // Trigger: external_event
  eventType?: string;
  expressionFilter?: string;
  // Trigger: schedule
  scheduleCron?: string;
  scheduleLabel?: string;

  // Condition: eligibility
  requireRegistered?: boolean;
  // Condition: frequency_limit
  limitScope?: 'daily' | 'total';
  maxCount?: number;
  // Condition: time_window
  startTime?: string;
  endTime?: string;
  // Condition: asset_balance
  assetId?: string;
  metricField?: LedgerMetricField;
  operator?: '>=' | '>' | '==' | '<=';
  threshold?: number;
  // Condition: expression (visual Chinese rules + legacy fallback string)
  expression?: string;
  conditionLogic?: 'all' | 'any';
  conditionRules?: ConditionRule[];

  // Per-component execution preconditions (must pass before executing this node)
  preconditionLogic?: 'all' | 'any';
  preconditions?: ConditionRule[];

  // Action: grant_asset / deduct_asset / update_leaderboard
  amount?: number;
  leaderboardName?: string;

  // Action: lottery_draw
  lotteryMode?: 'weighted_draw' | 'team_pool_split';
  requireAssetId?: string;
  requireAssetMin?: number;
  costAssetId?: string;
  costAmount?: number;
  weightRules?: LotteryWeightRule[];
  prizes?: LotteryPrize[];
  // Team pool split
  poolTotalAmount?: number;
  poolAssetId?: string;
  splitStrategy?: 'equal' | 'random_lucky';
  winningTeam?: string;

  // Action: open_overlay / navigate_page
  targetCanvasId?: string;

  // Action: external_reward
  rewardAssetId?: string;
  rewardAmount?: number;
  rewardChannel?: string;

  // Action: register_activity / participate_activity / daily_checkin / join_team / invite_assist / show_toast
  preventDuplicateRegister?: boolean;
  bonusAssetId?: string;
  bonusAmount?: number;
  autoRegisterOnParticipate?: boolean;
  participateTag?: string;
  targetTeamName?: string;
  allowSwitchTeam?: boolean;
  assistMaxCount?: number;
  toastText?: string;
  toastLevel?: 'success' | 'info' | 'error';

  // Action: update_ui_state (change page UI state/style using flow node data)
  uiTargetCanvasId?: string;
  uiTargetElementId?: string;
  uiVisibility?: 'keep' | 'show' | 'hide';
  uiDisabled?: 'keep' | 'enable' | 'disable';
  uiTextTemplate?: string;
  uiBgColor?: string;
  uiTextColor?: string;
  uiBorderColor?: string;
  uiOpacity?: number;
  uiAnimation?: 'none' | 'pulse' | 'bounce' | 'shake';
}

export interface FlowNode {
  id: string;
  category: FlowNodeCategory;
  subType: TriggerSubType | ConditionSubType | ActionSubType;
  title: string;
  x: number;
  y: number;
  config: FlowNodeConfig;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  branch: 'default' | 'true' | 'false';
}

export interface ActivityFlow {
  id: string;
  name: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface ActivityDraft {
  canvases: ActivityCanvas[];
  flows: ActivityFlow[];
  assets: AssetDefinition[];
}

export interface PublishedSnapshot {
  version: number;
  publishedAt: string;
  data: ActivityDraft;
}

export interface ActivityRecord {
  id: string; // Read-only ACT-YYYYMM-NNN
  name: string;
  status: ActivityStatus;
  updatedAt: string;
  createdAt: string;
  draft: ActivityDraft;
  publishedSnapshot: PublishedSnapshot | null;
}

// Runtime Sandbox & Diagnostics Types
export interface AssetAccountState {
  available_balance: number;
  total_earned: number;
}

export interface LedgerEntry {
  id: string;
  timestamp: string;
  activityId: string;
  userId: string;
  assetId: string;
  assetName: string;
  delta: number;
  availableAfter: number;
  totalEarnedAfter: number;
  reason: string;
  bizId: string;
}

export interface LeaderboardEntry {
  userId: string;
  nickname: string;
  teamName: string;
  score: number;
  updatedAt: number; // for tie-breaking (earlier wins)
}

export interface UiElementOverride {
  visible?: boolean;
  disabled?: boolean;
  text?: string;
  backgroundColor?: string;
  textColor?: string;
  borderColor?: string;
  opacity?: number;
  animation?: 'none' | 'pulse' | 'bounce' | 'shake';
}

export interface SandboxUser {
  userId: string;
  nickname: string;
  registered: boolean;
  teamName: string;
  participationCount: number;
  checkedInToday: boolean;
  checkinStreak: number;
  assistCount: number;
  accounts: Record<string, AssetAccountState>; // keyed by assetId
  frequencyCounts: Record<string, { daily: number; total: number }>; // keyed by nodeId
  uiOverrides: Record<string, UiElementOverride>; // keyed by blockId or overlayId
}

export interface ExecutionStep {
  stepIndex: number;
  nodeId: string;
  nodeTitle: string;
  nodeCategory: FlowNodeCategory;
  incomingEdgeId?: string;
  outcome: 'triggered' | 'passed' | 'blocked' | 'executed' | 'error';
  message: string;
  detail?: string;
  assetDeltas?: Array<{ assetId: string; assetName: string; delta: number }>;
  openOverlayId?: string;
  navigatePageId?: string;
  toastMessage?: { text: string; level: 'success' | 'info' | 'error' };
  uiPatch?: { elementId: string; elementLabel: string; patch: UiElementOverride };
}

export interface TraceRecord {
  id: string;
  timestamp: string;
  activityId: string;
  flowId: string;
  flowName: string;
  userId: string;
  userNickname: string;
  triggerType: TriggerSubType;
  triggerSummary: string;
  bizId: string;
  dedupeBlocked: boolean;
  payload?: Record<string, unknown>;
  steps: ExecutionStep[];
  ledgerEntries: LedgerEntry[];
  finalStatus: 'success' | 'intercepted' | 'deduplicated';
  interceptReason?: string;
}

export interface TriggerElementOption {
  elementId: string;
  canvasId: string;
  canvasName: string;
  canvasKind: CanvasKind;
  label: string;
  sourceType: 'button' | 'hotspot' | 'image_button';
}

export interface UiTargetElementOption {
  elementId: string;
  canvasId: string;
  canvasName: string;
  canvasKind: CanvasKind;
  label: string;
  elementTypeLabel: string;
}
