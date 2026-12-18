import {
  ActivityDraft,
  ActivityFlow,
  AssetDefinition,
  ExecutionStep,
  FlowNode,
  LeaderboardEntry,
  LedgerEntry,
  LedgerMetricField,
  SandboxUser,
  TraceRecord,
  TriggerSubType,
  UiElementOverride,
} from '../types/engine';
import { collectUiTargetElements, createUid } from './storage';
import { evaluateConditionRules } from './flowDataCatalog';

export function createDefaultSandboxUsers(assets: AssetDefinition[]): SandboxUser[] {
  const emptyAccounts: SandboxUser['accounts'] = {};
  const richAccounts: SandboxUser['accounts'] = {};
  for (const a of assets) {
    emptyAccounts[a.id] = { available_balance: 0, total_earned: 0 };
    richAccounts[a.id] = {
      available_balance: a.category === 'numeric' ? 50 : a.category === 'quota' ? 3 : 0,
      total_earned: a.category === 'numeric' ? 80 : a.category === 'quota' ? 5 : 0,
    };
  }

  return [
    {
      userId: 'U-NEW-001',
      nickname: '新用户（未报名）',
      registered: false,
      teamName: '星辰队',
      participationCount: 0,
      checkedInToday: false,
      checkinStreak: 0,
      assistCount: 0,
      accounts: emptyAccounts,
      frequencyCounts: {},
      uiOverrides: {},
    },
    {
      userId: 'U-OLD-002',
      nickname: '已报名老用户',
      registered: true,
      teamName: '逐光队',
      participationCount: 2,
      checkedInToday: false,
      checkinStreak: 3,
      assistCount: 1,
      accounts: richAccounts,
      frequencyCounts: {},
      uiOverrides: {},
    },
  ];
}

export function createInitialLeaderboard(users: SandboxUser[]): LeaderboardEntry[] {
  const now = Date.now();
  return [
    { userId: 'U-DEMO-801', nickname: '林知夏', teamName: '逐光队', score: 120, updatedAt: now - 60000 },
    { userId: 'U-DEMO-802', nickname: '周明远', teamName: '星辰队', score: 95, updatedAt: now - 45000 },
    ...users.map((u, idx) => ({
      userId: u.userId,
      nickname: u.nickname,
      teamName: u.teamName,
      score: idx === 1 ? 80 : 0,
      updatedAt: now - 10000 + idx * 1000,
    })),
  ].sort(compareLeaderboardEntries);
}

export function compareLeaderboardEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (b.score !== a.score) return b.score - a.score;
  return a.updatedAt - b.updatedAt; // Same score: earlier timestamp wins (ZSet encoding rule)
}

export function getAssetValue(user: SandboxUser, assetId: string | undefined, field: LedgerMetricField = 'available_balance'): number {
  if (!assetId) return 0;
  const acc = user.accounts[assetId];
  if (!acc) return 0;
  return field === 'total_earned' ? acc.total_earned : acc.available_balance;
}

export function resolveInlineTemplate(text: string, user: SandboxUser, assets: AssetDefinition[]): string {
  if (!text) return '';
  return text.replace(/\{\{asset:([^:}]+):(available_balance|total_earned)\}\}/g, (_m, assetId: string, field: LedgerMetricField) => {
    const asset = assets.find((a) => a.id === assetId);
    const val = getAssetValue(user, assetId, field);
    return `${val}${asset?.unit ? asset.unit : ''}`;
  });
}

// Resolve flow-runtime data variables: {{asset:...}}, {{node:<nodeId>.<field>}}, {{last.<field>}}, {{user.<field>}}, {{event.payload.<field>}}
export function resolveFlowDataTemplate(
  text: string,
  context: Record<string, unknown>,
  user: SandboxUser,
  assets: AssetDefinition[]
): string {
  if (!text) return '';
  const withAssets = resolveInlineTemplate(text, user, assets);
  return withAssets.replace(/\{\{([^}]+)\}\}/g, (match, exprRaw: string) => {
    const expr = exprRaw.trim();
    if (expr.startsWith('node:')) {
      const rest = expr.slice(5);
      const dotIdx = rest.indexOf('.');
      if (dotIdx > 0) {
        const nodeId = rest.slice(0, dotIdx);
        const fieldPath = rest.slice(dotIdx + 1);
        const nodesMap = context.nodes as Record<string, Record<string, unknown>> | undefined;
        const nodeData = nodesMap?.[nodeId];
        if (nodeData) {
          const val = resolvePath(nodeData, fieldPath);
          if (val !== undefined && val !== null) return String(val);
        }
      }
      return '';
    }
    const val = resolvePath(context, expr);
    if (val !== undefined && val !== null) return String(val);
    return match;
  });
}

// Safe expression evaluator without eval/Function (supports &&, ||, ==, !=, >=, <=, >, <)
function resolvePath(context: Record<string, unknown>, path: string): unknown {
  const parts = path.trim().split('.');
  let current: unknown = context;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

function parseLiteralOrPath(raw: string, context: Record<string, unknown>): unknown {
  const token = raw.trim();
  if ((token.startsWith("'") && token.endsWith("'")) || (token.startsWith('"') && token.endsWith('"'))) {
    return token.slice(1, -1);
  }
  if (token === 'true') return true;
  if (token === 'false') return false;
  if (token === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(token)) return Number(token);
  return resolvePath(context, token);
}

function evaluateClause(clause: string, context: Record<string, unknown>): { passed: boolean; detail: string } {
  const trimmed = clause.trim();
  if (!trimmed) return { passed: true, detail: '空表达式默认通过' };

  const match = trimmed.match(/^(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
  if (!match) {
    const val = parseLiteralOrPath(trimmed, context);
    const truthy = Boolean(val);
    return { passed: truthy, detail: `${trimmed} => ${String(val)}` };
  }

  const [, leftRaw, op, rightRaw] = match;
  const left = parseLiteralOrPath(leftRaw, context);
  const right = parseLiteralOrPath(rightRaw, context);

  let passed = false;
  switch (op) {
    case '==':
      passed = left == right; // intentional loose comparison for numeric strings in JSON payloads
      break;
    case '!=':
      passed = left != right;
      break;
    case '>=':
      passed = Number(left) >= Number(right);
      break;
    case '<=':
      passed = Number(left) <= Number(right);
      break;
    case '>':
      passed = Number(left) > Number(right);
      break;
    case '<':
      passed = Number(left) < Number(right);
      break;
  }

  return {
    passed,
    detail: `${leftRaw.trim()}(${JSON.stringify(left)}) ${op} ${rightRaw.trim()}(${JSON.stringify(right)}) => ${passed ? '通过' : '不满足'}`,
  };
}

export function evaluateExpression(
  expression: string | undefined,
  context: Record<string, unknown>
): { passed: boolean; detail: string } {
  const expr = (expression || '').trim();
  if (!expr) return { passed: true, detail: '无附加表达式过滤' };

  const orParts = expr.split('||');
  const orDetails: string[] = [];

  for (const orPart of orParts) {
    const andParts = orPart.split('&&');
    let andAllPassed = true;
    const andDetails: string[] = [];
    for (const clause of andParts) {
      const res = evaluateClause(clause, context);
      andDetails.push(res.detail);
      if (!res.passed) {
        andAllPassed = false;
      }
    }
    orDetails.push(andDetails.join(' 且 '));
    if (andAllPassed) {
      return { passed: true, detail: andDetails.join('；') };
    }
  }

  return { passed: false, detail: orDetails.join(' 或 ') };
}

// Double-mean random split ensuring strict exact sum to totalPool (precision 2 decimals)
function computeRandomLuckySplit(totalAmount: number, count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [Number(totalAmount.toFixed(2))];
  const totalCents = Math.round(totalAmount * 100);
  if (totalCents <= count) {
    return Array.from({ length: count }, (_, i) => (i < totalCents ? 0.01 : 0));
  }
  let remaining = totalCents;
  const result: number[] = [];
  for (let i = 0; i < count - 1; i++) {
    const peopleLeft = count - i;
    const maxSafe = Math.max(1, Math.floor((remaining / peopleLeft) * 2));
    const share = Math.max(1, Math.min(remaining - (peopleLeft - 1), Math.floor(Math.random() * maxSafe) + 1));
    result.push(share / 100);
    remaining -= share;
  }
  result.push(remaining / 100);
  return result;
}

// Equal split with remainder added to top-ranked member to avoid fund leakage
function computeEqualSplit(totalAmount: number, count: number): number[] {
  if (count <= 0) return [];
  const totalCents = Math.round(totalAmount * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;
  return Array.from({ length: count }, (_, idx) => (baseCents + (idx === 0 ? remainder : 0)) / 100);
}

export interface ExecuteFlowInput {
  activityId: string;
  draft: ActivityDraft;
  flow: ActivityFlow;
  triggerNode: FlowNode;
  triggerSummary: string;
  user: SandboxUser;
  leaderboard: LeaderboardEntry[];
  processedBizIds: Set<string>;
  bizId: string;
  eventPayload?: Record<string, unknown>;
}

export interface ExecuteFlowResult {
  updatedUser: SandboxUser;
  updatedLeaderboard: LeaderboardEntry[];
  updatedAssets: AssetDefinition[];
  newBizIds: Set<string>;
  steps: ExecutionStep[];
  trace: TraceRecord;
}

export function executeFlow(input: ExecuteFlowInput): ExecuteFlowResult {
  const {
    activityId,
    draft,
    flow,
    triggerNode,
    triggerSummary,
    bizId,
    eventPayload,
  } = input;

  const user: SandboxUser = JSON.parse(JSON.stringify(input.user));
  if (!user.uiOverrides) user.uiOverrides = {};
  const assets: AssetDefinition[] = JSON.parse(JSON.stringify(draft.assets));
  const leaderboard: LeaderboardEntry[] = JSON.parse(JSON.stringify(input.leaderboard));
  const newBizIds = new Set(input.processedBizIds);
  const steps: ExecutionStep[] = [];
  const ledgerEntries: LedgerEntry[] = [];
  const nowIso = new Date().toISOString();

  const findAsset = (id?: string) => assets.find((a) => a.id === id);

  const ensureAccount = (assetId: string) => {
    if (!user.accounts[assetId]) {
      user.accounts[assetId] = { available_balance: 0, total_earned: 0 };
    }
    return user.accounts[assetId];
  };

  const applyLedgerDelta = (
    assetId: string,
    delta: number,
    reason: string
  ): { ok: boolean; error?: string; entry?: LedgerEntry } => {
    const asset = findAsset(assetId);
    if (!asset) return { ok: false, error: '目标资产不存在' };
    const acc = ensureAccount(assetId);

    if (delta < 0) {
      const need = Math.abs(delta);
      if (acc.available_balance < need) {
        return {
          ok: false,
          error: `资产「${asset.name}」可用余额不足（当前 ${acc.available_balance}，需扣减 ${need}）`,
        };
      }
      acc.available_balance = Number((acc.available_balance - need).toFixed(2));
    } else if (delta > 0) {
      if (asset.totalStock !== null && asset.issuedCount + delta > asset.totalStock) {
        return {
          ok: false,
          error: `资产「${asset.name}」总库存不足（剩余 ${Math.max(0, asset.totalStock - asset.issuedCount)}）`,
        };
      }
      if (asset.perUserLimit !== null && acc.total_earned + delta > asset.perUserLimit) {
        return {
          ok: false,
          error: `资产「${asset.name}」达到单人获取上限（上限 ${asset.perUserLimit}）`,
        };
      }
      acc.available_balance = Number((acc.available_balance + delta).toFixed(2));
      acc.total_earned = Number((acc.total_earned + delta).toFixed(2));
      asset.issuedCount = Number((asset.issuedCount + delta).toFixed(2));
    }

    const entry: LedgerEntry = {
      id: createUid('ldg'),
      timestamp: new Date().toISOString(),
      activityId,
      userId: user.userId,
      assetId: asset.id,
      assetName: asset.name,
      delta,
      availableAfter: acc.available_balance,
      totalEarnedAfter: acc.total_earned,
      reason,
      bizId,
    };
    ledgerEntries.push(entry);
    return { ok: true, entry };
  };

  // Dedupe check for external events
  if (triggerNode.subType === 'external_event' && newBizIds.has(`${activityId}:${bizId}`)) {
    steps.push({
      stepIndex: 0,
      nodeId: triggerNode.id,
      nodeTitle: triggerNode.title,
      nodeCategory: 'trigger',
      outcome: 'blocked',
      message: `幂等拦截：业务单号 bizId=${bizId} 已处理过`,
      detail: '外部事件总线执行严格 bizId 幂等去重，防止重复发奖。',
    });

    const trace: TraceRecord = {
      id: createUid('trace'),
      timestamp: nowIso,
      activityId,
      flowId: flow.id,
      flowName: flow.name,
      userId: user.userId,
      userNickname: user.nickname,
      triggerType: triggerNode.subType as TriggerSubType,
      triggerSummary,
      bizId,
      dedupeBlocked: true,
      payload: eventPayload,
      steps,
      ledgerEntries,
      finalStatus: 'deduplicated',
      interceptReason: `bizId (${bizId}) 幂等去重命中`,
    };

    return {
      updatedUser: user,
      updatedLeaderboard: leaderboard,
      updatedAssets: assets,
      newBizIds,
      steps,
      trace,
    };
  }

  if (triggerNode.subType === 'external_event') {
    newBizIds.add(`${activityId}:${bizId}`);
  }

  const nodeOutputs: Record<string, Record<string, unknown>> = {};
  const buildUserContext = () => ({
    userId: user.userId,
    nickname: user.nickname,
    registered: user.registered,
    registeredText: user.registered ? '已报名' : '未报名',
    teamName: user.teamName,
    participationCount: user.participationCount || 0,
    checkedInToday: Boolean(user.checkedInToday),
    checkinStatusText: user.checkedInToday ? '今日已签' : '今日未签',
    checkinStreak: user.checkinStreak || 0,
    assistCount: user.assistCount || 0,
  });

  const evalContext: Record<string, unknown> = {
    event: {
      type: triggerNode.config.eventType || 'EXTERNAL_EVENT',
      bizId,
      userId: user.userId,
      payload: eventPayload || {},
    },
    user: buildUserContext(),
    last: {
      nodeId: triggerNode.id,
      title: triggerNode.title,
      message: triggerSummary,
      outcome: 'triggered',
    },
    nodes: nodeOutputs,
  };
  nodeOutputs[triggerNode.id] = {
    title: triggerNode.title,
    message: triggerSummary,
    outcome: 'triggered',
  };

  // Check trigger-level expression filter for external events
  if (triggerNode.subType === 'external_event' && triggerNode.config.expressionFilter) {
    const expRes = evaluateExpression(triggerNode.config.expressionFilter, evalContext);
    if (!expRes.passed) {
      steps.push({
        stepIndex: 0,
        nodeId: triggerNode.id,
        nodeTitle: triggerNode.title,
        nodeCategory: 'trigger',
        outcome: 'blocked',
        message: '外部事件未通过表达式过滤',
        detail: expRes.detail,
      });
      const trace: TraceRecord = {
        id: createUid('trace'),
        timestamp: nowIso,
        activityId,
        flowId: flow.id,
        flowName: flow.name,
        userId: user.userId,
        userNickname: user.nickname,
        triggerType: triggerNode.subType as TriggerSubType,
        triggerSummary,
        bizId,
        dedupeBlocked: false,
        payload: eventPayload,
        steps,
        ledgerEntries,
        finalStatus: 'intercepted',
        interceptReason: expRes.detail,
      };
      return { updatedUser: user, updatedLeaderboard: leaderboard, updatedAssets: assets, newBizIds, steps, trace };
    }
  }

  // Trigger succeeded
  steps.push({
    stepIndex: 0,
    nodeId: triggerNode.id,
    nodeTitle: triggerNode.title,
    nodeCategory: 'trigger',
    outcome: 'triggered',
    message: `已触发：${triggerSummary}`,
    detail:
      triggerNode.subType === 'external_event'
        ? `事件 ${triggerNode.config.eventType || 'CUSTOM'} · bizId=${bizId}`
        : undefined,
  });

  // BFS / queue traversal with cycle protection
  const visited = new Set<string>([triggerNode.id]);
  const queue: Array<{ nodeId: string; incomingEdgeId?: string }> = [];

  for (const edge of flow.edges) {
    if (edge.source === triggerNode.id) {
      queue.push({ nodeId: edge.target, incomingEdgeId: edge.id });
    }
  }

  let interceptReason: string | undefined;

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.nodeId)) continue;
    visited.add(current.nodeId);

    const node = flow.nodes.find((n) => n.id === current.nodeId);
    if (!node) continue;

    if (node.category === 'condition') {
      let passed = true;
      let detail = '';

      if (node.subType === 'eligibility') {
        const needReg = node.config.requireRegistered !== false;
        passed = needReg ? user.registered : !user.registered;
        detail = needReg
          ? `校验已报名资格：当前用户${user.registered ? '已报名（通过）' : '未报名（不满足）'}`
          : `校验新用户资格：当前用户${!user.registered ? '未报名新户（通过）' : '已报名老户（不满足）'}`;
      } else if (node.subType === 'frequency_limit') {
        const scope = node.config.limitScope || 'daily';
        const maxCount = node.config.maxCount ?? 1;
        const record = user.frequencyCounts[node.id] || { daily: 0, total: 0 };
        const used = scope === 'daily' ? record.daily : record.total;
        passed = used < maxCount;
        detail = `${scope === 'daily' ? '每日' : '活动总计'}频次限制：已使用 ${used}/${maxCount} 次`;
        if (passed) {
          user.frequencyCounts[node.id] = {
            daily: record.daily + 1,
            total: record.total + 1,
          };
        }
      } else if (node.subType === 'time_window') {
        const nowMs = Date.now();
        const startMs = node.config.startTime ? new Date(node.config.startTime).getTime() : 0;
        const endMs = node.config.endTime ? new Date(node.config.endTime).getTime() : Infinity;
        passed = nowMs >= startMs && nowMs <= endMs;
        detail = passed ? '处于有效时间窗口内' : '不在配置的时间窗口范围内';
      } else if (node.subType === 'asset_balance') {
        const field = node.config.metricField || 'available_balance';
        const val = getAssetValue(user, node.config.assetId, field);
        const target = node.config.threshold ?? 1;
        const op = node.config.operator || '>=';
        const assetName = findAsset(node.config.assetId)?.name || '未选择资产';
        if (op === '>=') passed = val >= target;
        else if (op === '>') passed = val > target;
        else if (op === '==') passed = val === target;
        else if (op === '<=') passed = val <= target;
        detail = `「${assetName}」${field === 'available_balance' ? '可用余额' : '累计获得'}=${val} ${op} ${target}`;
      } else if (node.subType === 'expression') {
        if (node.config.conditionRules && node.config.conditionRules.length > 0) {
          const ruleRes = evaluateConditionRules(
            node.config.conditionRules,
            node.config.conditionLogic || 'all',
            {
              user,
              event: {
                type: triggerNode.config.eventType || 'EXTERNAL_EVENT',
                payload: eventPayload || {},
              },
              last: evalContext.last as Record<string, unknown> | undefined,
              nodeOutputs,
            },
            flow,
            draft
          );
          passed = ruleRes.passed;
          detail =
            ruleRes.details.length > 0
              ? `${ruleRes.summary}；${ruleRes.details.join('；')}`
              : ruleRes.summary;
        } else {
          const res = evaluateExpression(node.config.expression, evalContext);
          passed = res.passed;
          detail = res.detail;
        }
      }

      steps.push({
        stepIndex: steps.length,
        nodeId: node.id,
        nodeTitle: node.title,
        nodeCategory: 'condition',
        incomingEdgeId: current.incomingEdgeId,
        outcome: passed ? 'passed' : 'blocked',
        message: passed ? '条件满足 → 走「满足」分支' : '条件不满足 → 走「不满足」分支',
        detail,
      });

      const condOut = {
        nodeId: node.id,
        title: node.title,
        outcome: passed ? 'passed' : 'blocked',
        passed,
        statusText: passed ? '条件满足' : '条件不满足',
        message: passed ? '条件满足' : '条件不满足',
        detail,
      };
      nodeOutputs[node.id] = condOut;
      evalContext.last = condOut;
      evalContext.user = buildUserContext();

      const targetBranch = passed ? 'true' : 'false';
      const matchingEdges = flow.edges.filter(
        (e) => e.source === node.id && (e.branch === targetBranch || (passed && e.branch === 'default'))
      );

      if (!passed && matchingEdges.length === 0) {
        interceptReason = `${node.title}：${detail}`;
      }

      for (const edge of matchingEdges) {
        queue.push({ nodeId: edge.target, incomingEdgeId: edge.id });
      }
      continue;
    }

    // Execution Component (Action)
    const deltas: Array<{ assetId: string; assetName: string; delta: number }> = [];
    let actionOk = true;
    let message = '';
    let detail = '';
    let openOverlayId: string | undefined;
    let navigatePageId: string | undefined;
    let toastMessage: { text: string; level: 'success' | 'info' | 'error' } | undefined;
    let uiPatch: { elementId: string; elementLabel: string; patch: UiElementOverride } | undefined;
    const extraOutput: Record<string, unknown> = {};
    evalContext.user = buildUserContext();

    // Per-component execution precondition check (must pass before executing this node)
    const preconditions = node.config.preconditions || [];
    if (preconditions.length > 0) {
      const preRes = evaluateConditionRules(
        preconditions,
        node.config.preconditionLogic || 'all',
        {
          user,
          event: {
            type: triggerNode.config.eventType || 'EXTERNAL_EVENT',
            payload: eventPayload || {},
          },
          last: evalContext.last as Record<string, unknown> | undefined,
          nodeOutputs,
        },
        flow,
        draft
      );
      if (!preRes.passed) {
        actionOk = false;
        message = '未满足执行前置条件，节点跳过执行 → 走「失败」分支';
        detail = `${preRes.summary}；${preRes.details.join('；')}`;

        steps.push({
          stepIndex: steps.length,
          nodeId: node.id,
          nodeTitle: node.title,
          nodeCategory: 'action',
          incomingEdgeId: current.incomingEdgeId,
          outcome: 'blocked',
          message,
          detail,
        });

        const blockedOut: Record<string, unknown> = {
          nodeId: node.id,
          title: node.title,
          outcome: 'blocked',
          success: false,
          statusText: '执行失败',
          message,
          detail,
        };
        nodeOutputs[node.id] = blockedOut;
        evalContext.last = blockedOut;
        evalContext.user = buildUserContext();

        const failEdges = flow.edges.filter((e) => e.source === node.id && e.branch === 'false');
        if (failEdges.length === 0) {
          interceptReason = `${node.title}：${preRes.summary}`;
        } else {
          for (const edge of failEdges) {
            queue.push({ nodeId: edge.target, incomingEdgeId: edge.id });
          }
        }
        continue;
      }
    }

    if (node.subType === 'register_activity') {
      if (node.config.preventDuplicateRegister !== false && user.registered) {
        actionOk = false;
        message = '用户已报名，无需重复报名';
        interceptReason = message;
      } else {
        user.registered = true;
        const bonusAmt = Number(node.config.bonusAmount ?? 0);
        if (node.config.bonusAssetId && bonusAmt > 0) {
          const bonusRes = applyLedgerDelta(
            node.config.bonusAssetId,
            bonusAmt,
            `报名活动「${node.title}」附赠奖励`
          );
          if (bonusRes.ok && bonusRes.entry) {
            deltas.push({
              assetId: bonusRes.entry.assetId,
              assetName: bonusRes.entry.assetName,
              delta: bonusAmt,
            });
            message = `报名活动成功，发放 ${bonusRes.entry.assetName} +${bonusAmt}`;
            detail = `报名状态已更新为「已报名」，可用余额 ${bonusRes.entry.availableAfter}`;
          } else {
            message = '报名活动成功（附赠资产发放跳过）';
            detail = bonusRes.error || '用户状态已更新为已报名';
          }
        } else {
          message = '报名活动成功';
          detail = `用户 ${user.userId} 状态已变更为「已报名」`;
        }
      }
    } else if (node.subType === 'participate_activity') {
      if (!user.registered && !node.config.autoRegisterOnParticipate) {
        actionOk = false;
        message = '尚未报名，无法参与活动';
        interceptReason = message;
      } else {
        let autoRegNote = '';
        if (!user.registered && node.config.autoRegisterOnParticipate) {
          user.registered = true;
          autoRegNote = '已自动完成报名；';
        }
        const costAmt = Number(node.config.costAmount ?? 0);
        if (node.config.costAssetId && costAmt > 0) {
          const costRes = applyLedgerDelta(
            node.config.costAssetId,
            -Math.abs(costAmt),
            `参与活动「${node.title}」扣减消耗`
          );
          if (!costRes.ok) {
            actionOk = false;
            message = costRes.error || '参与消耗扣减失败';
            interceptReason = message;
          } else if (costRes.entry) {
            deltas.push({
              assetId: costRes.entry.assetId,
              assetName: costRes.entry.assetName,
              delta: -Math.abs(costAmt),
            });
          }
        }
        if (actionOk) {
          user.participationCount = (user.participationCount || 0) + 1;
          const bonusAmt = Number(node.config.bonusAmount ?? 0);
          let bonusNote = '';
          if (node.config.bonusAssetId && bonusAmt > 0) {
            const bonusRes = applyLedgerDelta(
              node.config.bonusAssetId,
              bonusAmt,
              `参与活动「${node.title}」发放奖励`
            );
            if (bonusRes.ok && bonusRes.entry) {
              deltas.push({
                assetId: bonusRes.entry.assetId,
                assetName: bonusRes.entry.assetName,
                delta: bonusAmt,
              });
              bonusNote = `，发放 ${bonusRes.entry.assetName} +${bonusAmt}`;
            }
          }
          const tagNote = node.config.participateTag ? `（${node.config.participateTag}）` : '';
          message = `参与活动成功${tagNote}${bonusNote}`;
          detail = `${autoRegNote}累计参与第 ${user.participationCount} 次`;
        }
      }
    } else if (node.subType === 'daily_checkin') {
      if (user.checkedInToday) {
        actionOk = false;
        message = '今日已完成签到，请明日再来';
        interceptReason = message;
      } else {
        user.checkedInToday = true;
        user.checkinStreak = (user.checkinStreak || 0) + 1;
        const bonusAmt = Number(node.config.bonusAmount ?? 0);
        if (node.config.bonusAssetId && bonusAmt > 0) {
          const bonusRes = applyLedgerDelta(
            node.config.bonusAssetId,
            bonusAmt,
            `每日签到「${node.title}」奖励`
          );
          if (bonusRes.ok && bonusRes.entry) {
            deltas.push({
              assetId: bonusRes.entry.assetId,
              assetName: bonusRes.entry.assetName,
              delta: bonusAmt,
            });
            message = `每日签到成功，获得 ${bonusRes.entry.assetName} +${bonusAmt}`;
            detail = `已连续签到 ${user.checkinStreak} 天`;
          } else {
            message = `每日签到成功（连签 ${user.checkinStreak} 天）`;
            detail = bonusRes.error || '';
          }
        } else {
          message = `每日签到成功（连签 ${user.checkinStreak} 天）`;
          detail = `今日签到状态已标记为已完成`;
        }
      }
    } else if (node.subType === 'join_team') {
      const targetTeam = (node.config.targetTeamName || '逐光队').trim();
      if (user.teamName === targetTeam) {
        message = `当前已在队伍「${targetTeam}」中`;
        detail = '队伍归属保持不变';
      } else if (user.teamName && node.config.allowSwitchTeam === false) {
        actionOk = false;
        message = `已归属「${user.teamName}」，当前规则不允许更换队伍`;
        interceptReason = message;
      } else {
        const prevTeam = user.teamName;
        user.teamName = targetTeam;
        const lbIdx = leaderboard.findIndex((e) => e.userId === user.userId);
        if (lbIdx >= 0) {
          leaderboard[lbIdx] = { ...leaderboard[lbIdx], teamName: targetTeam };
        }
        message = `成功加入队伍「${targetTeam}」`;
        detail = prevTeam ? `队伍变更：${prevTeam} → ${targetTeam}` : `已分配至「${targetTeam}」`;
      }
    } else if (node.subType === 'invite_assist') {
      const maxAssist = Math.max(1, Number(node.config.assistMaxCount ?? 5));
      if ((user.assistCount || 0) >= maxAssist) {
        actionOk = false;
        message = `好友助力已达上限（${user.assistCount}/${maxAssist}）`;
        interceptReason = message;
      } else {
        user.assistCount = (user.assistCount || 0) + 1;
        const bonusAmt = Number(node.config.bonusAmount ?? 0);
        if (node.config.bonusAssetId && bonusAmt > 0) {
          const bonusRes = applyLedgerDelta(
            node.config.bonusAssetId,
            bonusAmt,
            `好友助力「${node.title}」奖励`
          );
          if (bonusRes.ok && bonusRes.entry) {
            deltas.push({
              assetId: bonusRes.entry.assetId,
              assetName: bonusRes.entry.assetName,
              delta: bonusAmt,
            });
            message = `好友助力成功，获得 ${bonusRes.entry.assetName} +${bonusAmt}`;
            detail = `当前助力进度：${user.assistCount} / ${maxAssist}`;
          } else {
            message = `好友助力成功（${user.assistCount}/${maxAssist}）`;
            detail = bonusRes.error || '';
          }
        } else {
          message = `好友助力成功（进度 ${user.assistCount}/${maxAssist}）`;
          detail = '已记录一次有效好友助力';
        }
      }
    } else if (node.subType === 'show_toast') {
      const rawText = (node.config.toastText || '操作已完成').trim();
      const text = resolveFlowDataTemplate(rawText, evalContext, user, assets);
      const level = node.config.toastLevel || 'info';
      toastMessage = { text, level };
      message = `弹出提示：「${text}」`;
      detail = `等级：${level === 'success' ? '成功' : level === 'error' ? '警告' : '普通'}`;
    } else if (node.subType === 'update_ui_state') {
      const targetId = node.config.uiTargetElementId || '';
      const allUiTargets = collectUiTargetElements(draft);
      const targetMeta = allUiTargets.find((t) => t.elementId === targetId);
      if (!targetId || !targetMeta) {
        actionOk = false;
        message = '未指定目标页面元素';
        interceptReason = message;
      } else {
        const patch: UiElementOverride = {};
        const changeSummary: string[] = [];

        if (node.config.uiVisibility === 'show') {
          patch.visible = true;
          changeSummary.push('显示');
        } else if (node.config.uiVisibility === 'hide') {
          patch.visible = false;
          changeSummary.push('隐藏');
        }

        if (node.config.uiDisabled === 'enable') {
          patch.disabled = false;
          changeSummary.push('启用');
        } else if (node.config.uiDisabled === 'disable') {
          patch.disabled = true;
          changeSummary.push('禁用');
        }

        if (node.config.uiTextTemplate && node.config.uiTextTemplate.trim()) {
          const resolvedText = resolveFlowDataTemplate(
            node.config.uiTextTemplate,
            evalContext,
            user,
            assets
          );
          patch.text = resolvedText;
          changeSummary.push(`文案→「${resolvedText}」`);
        }

        if (node.config.uiBgColor && node.config.uiBgColor.trim()) {
          patch.backgroundColor = node.config.uiBgColor.trim();
          changeSummary.push(`背景 ${patch.backgroundColor}`);
        }

        if (node.config.uiTextColor && node.config.uiTextColor.trim()) {
          patch.textColor = node.config.uiTextColor.trim();
          changeSummary.push(`文字色 ${patch.textColor}`);
        }

        if (node.config.uiBorderColor && node.config.uiBorderColor.trim()) {
          patch.borderColor = node.config.uiBorderColor.trim();
          changeSummary.push(`边框 ${patch.borderColor}`);
        }

        if (
          node.config.uiOpacity !== undefined &&
          node.config.uiOpacity !== null &&
          !Number.isNaN(Number(node.config.uiOpacity))
        ) {
          patch.opacity = Number(node.config.uiOpacity);
          changeSummary.push(`透明度 ${Math.round(patch.opacity * 100)}%`);
        }

        if (node.config.uiAnimation && node.config.uiAnimation !== 'none') {
          patch.animation = node.config.uiAnimation;
          const animLabel =
            patch.animation === 'pulse' ? '脉冲' : patch.animation === 'bounce' ? '弹跳' : '抖动';
          changeSummary.push(`动效 ${animLabel}`);
        }

        user.uiOverrides[targetId] = {
          ...(user.uiOverrides[targetId] || {}),
          ...patch,
        };
        uiPatch = {
          elementId: targetId,
          elementLabel: targetMeta.label,
          patch,
        };
        message = `更新页面元素「${targetMeta.label}」`;
        detail =
          changeSummary.length > 0
            ? changeSummary.join(' · ')
            : '未设置具体变更项（保持当前 UI 状态）';
      }
    } else if (node.subType === 'grant_asset') {
      const amount = Number(node.config.amount ?? 1);
      const res = applyLedgerDelta(node.config.assetId || '', amount, `组件「${node.title}」发放`);
      if (res.ok && res.entry) {
        deltas.push({ assetId: res.entry.assetId, assetName: res.entry.assetName, delta: amount });
        message = `发放 ${res.entry.assetName} +${amount}`;
        detail = `账本更新：可用余额 ${res.entry.availableAfter}，累计获得 ${res.entry.totalEarnedAfter}`;
        if (!user.registered) user.registered = true;
      } else {
        actionOk = false;
        message = res.error || '发放失败';
        interceptReason = message;
      }
    } else if (node.subType === 'deduct_asset') {
      const amount = Number(node.config.amount ?? 1);
      const res = applyLedgerDelta(node.config.assetId || '', -Math.abs(amount), `组件「${node.title}」扣减`);
      if (res.ok && res.entry) {
        deltas.push({ assetId: res.entry.assetId, assetName: res.entry.assetName, delta: -Math.abs(amount) });
        message = `扣减 ${res.entry.assetName} -${Math.abs(amount)}`;
        detail = `乐观锁校验通过：扣减后可用余额 ${res.entry.availableAfter}（累计获得保持 ${res.entry.totalEarnedAfter}）`;
      } else {
        actionOk = false;
        message = res.error || '扣减失败';
        interceptReason = message;
      }
    } else if (node.subType === 'lottery_draw') {
      const mode = node.config.lotteryMode || 'weighted_draw';

      // 1. Entry threshold check
      if (node.config.requireAssetId && (node.config.requireAssetMin ?? 0) > 0) {
        const curVal = getAssetValue(user, node.config.requireAssetId, 'available_balance');
        const reqAsset = findAsset(node.config.requireAssetId);
        if (curVal < (node.config.requireAssetMin ?? 1)) {
          actionOk = false;
          message = `未达抽奖门槛：需「${reqAsset?.name || '资产'}」≥ ${node.config.requireAssetMin}（当前 ${curVal}）`;
          interceptReason = message;
        }
      }

      // 2. Cost deduction
      if (actionOk && node.config.costAssetId && (node.config.costAmount ?? 0) > 0) {
        const costRes = applyLedgerDelta(
          node.config.costAssetId,
          -Math.abs(node.config.costAmount ?? 1),
          `抽奖组件「${node.title}」扣减消耗`
        );
        if (!costRes.ok) {
          actionOk = false;
          message = costRes.error || '抽奖消耗扣减失败';
          interceptReason = message;
        } else if (costRes.entry) {
          deltas.push({
            assetId: costRes.entry.assetId,
            assetName: costRes.entry.assetName,
            delta: -Math.abs(node.config.costAmount ?? 1),
          });
        }
      }

      if (actionOk) {
        if (mode === 'team_pool_split') {
          const totalPool = Number(node.config.poolTotalAmount ?? 100);
          const winningTeam = node.config.winningTeam || user.teamName || '逐光队';
          const strategy = node.config.splitStrategy || 'equal';
          const members = leaderboard.filter((m) => m.teamName === winningTeam);
          const teamSize = Math.max(1, members.length);
          const shares =
            strategy === 'random_lucky'
              ? computeRandomLuckySplit(totalPool, teamSize)
              : computeEqualSplit(totalPool, teamSize);

          const myIndex = members.findIndex((m) => m.userId === user.userId);
          const myShare = myIndex >= 0 ? shares[myIndex] : shares[0];
          const sumCheck = Number(shares.reduce((s, v) => s + v, 0).toFixed(2));

          if (user.teamName === winningTeam && node.config.poolAssetId) {
            const grantRes = applyLedgerDelta(
              node.config.poolAssetId,
              myShare,
              `队伍「${winningTeam}」瓜分奖池（${strategy === 'equal' ? '平分' : '拼手气'}）`
            );
            if (grantRes.ok && grantRes.entry) {
              deltas.push({
                assetId: grantRes.entry.assetId,
                assetName: grantRes.entry.assetName,
                delta: myShare,
              });
            }
          }

          message =
            user.teamName === winningTeam
              ? `获胜队伍「${winningTeam}」瓜分成功，当前用户分得 ${myShare}`
              : `获胜队伍为「${winningTeam}」，当前用户所在「${user.teamName}」未获分`;
          detail = `策略：${strategy === 'equal' ? '平分（尾差归首名）' : '拼手气二倍均值法'} · 总额 ${totalPool} · ${teamSize}人合计 ${sumCheck}（零超发）`;
        } else {
          // Weighted Draw: compute multi-asset weight contribution explicitly by rule's metricField
          const weightRules = node.config.weightRules || [];
          let bonusWeight = 0;
          const formulaParts: string[] = [];

          for (const rule of weightRules) {
            const asset = findAsset(rule.assetId);
            if (!asset) continue;
            const rawVal = getAssetValue(user, rule.assetId, rule.metricField);
            const contrib = Math.min(rule.maxContribution, Number((rawVal * rule.multiplier).toFixed(2)));
            bonusWeight += contrib;
            const fieldLabel = rule.metricField === 'available_balance' ? '可用余额' : '累计获得';
            formulaParts.push(`${asset.name}(${fieldLabel}=${rawVal}×${rule.multiplier}→+${contrib})`);
          }

          const prizes = node.config.prizes || [];
          if (prizes.length === 0) {
            message = `开奖权重计算完成（加成权重 +${bonusWeight.toFixed(1)}），尚未配置奖项`;
            detail = formulaParts.length > 0 ? formulaParts.join(' + ') : '无附加权重规则';
          } else {
            // Prefix-sum weighted sampling (bonusWeight boosts the top/grand prize odds)
            const effectiveWeights = prizes.map((p, idx) =>
              Math.max(1, p.baseWeight + (idx === 0 ? bonusWeight : 0))
            );
            const prefixSum: number[] = [];
            let accSum = 0;
            for (const w of effectiveWeights) {
              accSum += w;
              prefixSum.push(accSum);
            }
            const roll = Math.random() * accSum;
            let pickedIdx = 0;
            for (let i = 0; i < prefixSum.length; i++) {
              if (roll <= prefixSum[i]) {
                pickedIdx = i;
                break;
              }
            }
            const wonPrize = prizes[pickedIdx];
            const probPct = ((effectiveWeights[pickedIdx] / accSum) * 100).toFixed(1);

            if (wonPrize.assetId && wonPrize.amount > 0) {
              const grantRes = applyLedgerDelta(
                wonPrize.assetId,
                wonPrize.amount,
                `加权抽奖中奖：${wonPrize.name}`
              );
              if (grantRes.ok && grantRes.entry) {
                deltas.push({
                  assetId: grantRes.entry.assetId,
                  assetName: grantRes.entry.assetName,
                  delta: wonPrize.amount,
                });
              }
            }
            message = `加权抽中「${wonPrize.name}」（中奖概率 ${probPct}%）`;
            extraOutput.wonPrize = wonPrize.name;
            extraOutput.probPct = `${probPct}%`;
            detail =
              formulaParts.length > 0
                ? `权重合成：基础权重 + ${formulaParts.join(' + ')}（总权重 ${accSum.toFixed(1)}）`
                : `基础权重抽签（总权重 ${accSum.toFixed(1)}）`;
          }
        }
      }
    } else if (node.subType === 'open_overlay') {
      const target = draft.canvases.find((c) => c.id === node.config.targetCanvasId);
      if (target) {
        openOverlayId = target.id;
        message = `唤起${target.kind === 'modal' ? '弹窗' : '抽屉'}「${target.name}」`;
      } else {
        message = '未指定目标弹窗/抽屉';
      }
    } else if (node.subType === 'navigate_page') {
      const target = draft.canvases.find((c) => c.id === node.config.targetCanvasId);
      if (target) {
        navigatePageId = target.id;
        message = `跳转至页面「${target.name}」`;
      } else {
        message = '未指定跳转目标页面';
      }
    } else if (node.subType === 'update_leaderboard') {
      const scoreVal = node.config.assetId
        ? getAssetValue(user, node.config.assetId, node.config.metricField || 'total_earned')
        : Number(node.config.amount ?? 10);
      const existingIdx = leaderboard.findIndex((e) => e.userId === user.userId);
      if (existingIdx >= 0) {
        leaderboard[existingIdx] = {
          ...leaderboard[existingIdx],
          score: node.config.assetId ? scoreVal : leaderboard[existingIdx].score + scoreVal,
          updatedAt: Date.now(),
        };
      } else {
        leaderboard.push({
          userId: user.userId,
          nickname: user.nickname,
          teamName: user.teamName,
          score: scoreVal,
          updatedAt: Date.now(),
        });
      }
      leaderboard.sort(compareLeaderboardEntries);
      const rank = leaderboard.findIndex((e) => e.userId === user.userId) + 1;
      extraOutput.rank = rank;
      extraOutput.score = leaderboard[rank - 1].score;
      message = `排行榜已同步：当前分值 ${leaderboard[rank - 1].score}，排名第 ${rank}`;
      detail = '同分按到达时间戳早者居前（ZSet 反向时间戳规则）';
    } else if (node.subType === 'external_reward') {
      const rewardAsset = findAsset(node.config.rewardAssetId);
      const amount = Number(node.config.rewardAmount ?? 1);
      const idempotentKey = `${activityId}:${bizId}:${user.userId}`;
      if (rewardAsset) {
        const res = applyLedgerDelta(rewardAsset.id, amount, `外部权益 SPI 发放（${rewardAsset.externalCode || 'EXT'}）`);
        if (res.ok && res.entry) {
          deltas.push({ assetId: res.entry.assetId, assetName: res.entry.assetName, delta: amount });
          message = `外部权益发放成功：${rewardAsset.name} ×${amount}`;
          detail = `SPI RewardDistributor 幂等键：${idempotentKey}`;
        } else {
          actionOk = false;
          message = res.error || '外部权益发放拦截';
          interceptReason = message;
        }
      } else {
        message = `调用外部权益网关（幂等键：${idempotentKey}）`;
      }
    }

    steps.push({
      stepIndex: steps.length,
      nodeId: node.id,
      nodeTitle: node.title,
      nodeCategory: 'action',
      incomingEdgeId: current.incomingEdgeId,
      outcome: actionOk ? 'executed' : 'blocked',
      message,
      detail,
      assetDeltas: deltas.length > 0 ? deltas : undefined,
      openOverlayId,
      navigatePageId,
      toastMessage,
      uiPatch,
    });

    const nodeOut: Record<string, unknown> = {
      nodeId: node.id,
      title: node.title,
      outcome: actionOk ? 'executed' : 'blocked',
      success: actionOk,
      statusText: actionOk ? '执行成功' : '执行失败',
      message,
      detail,
      delta: deltas.length > 0 ? deltas[deltas.length - 1].delta : undefined,
      assetName: deltas.length > 0 ? deltas[deltas.length - 1].assetName : undefined,
      ...extraOutput,
    };
    nodeOutputs[node.id] = nodeOut;
    evalContext.last = nodeOut;
    evalContext.user = buildUserContext();

    if (actionOk) {
      const successEdges = flow.edges.filter(
        (e) => e.source === node.id && (e.branch === 'true' || e.branch === 'default')
      );
      for (const edge of successEdges) {
        queue.push({ nodeId: edge.target, incomingEdgeId: edge.id });
      }
    } else {
      const failEdges = flow.edges.filter(
        (e) => e.source === node.id && e.branch === 'false'
      );
      if (failEdges.length > 0) {
        // Failure is explicitly handled by a connected「失败」branch
        if (interceptReason === message) {
          interceptReason = undefined;
        }
        for (const edge of failEdges) {
          queue.push({ nodeId: edge.target, incomingEdgeId: edge.id });
        }
      } else if (!interceptReason) {
        interceptReason = message || `${node.title} 执行失败`;
      }
    }
  }

  const trace: TraceRecord = {
    id: createUid('trace'),
    timestamp: nowIso,
    activityId,
    flowId: flow.id,
    flowName: flow.name,
    userId: user.userId,
    userNickname: user.nickname,
    triggerType: triggerNode.subType as TriggerSubType,
    triggerSummary,
    bizId,
    dedupeBlocked: false,
    payload: eventPayload,
    steps,
    ledgerEntries,
    finalStatus: interceptReason ? 'intercepted' : 'success',
    interceptReason,
  };

  return {
    updatedUser: user,
    updatedLeaderboard: leaderboard,
    updatedAssets: assets,
    newBizIds,
    steps,
    trace,
  };
}
