import {
  ActivityDraft,
  ActivityFlow,
  ConditionOperator,
  ConditionRule,
  FlowNode,
  SandboxUser,
} from '../types/engine';

export interface FlowDataFieldOption {
  key: string;
  label: string;
  group: string;
  valueType: 'boolean' | 'number' | 'string' | 'enum';
  enumOptions?: Array<{ value: string; label: string }>;
  defaultValue: string;
}

export const CONDITION_OPERATOR_OPTIONS: Array<{
  value: ConditionOperator;
  label: string;
  types: Array<FlowDataFieldOption['valueType']>;
}> = [
  { value: 'eq', label: '等于', types: ['boolean', 'number', 'string', 'enum'] },
  { value: 'neq', label: '不等于', types: ['boolean', 'number', 'string', 'enum'] },
  { value: 'gte', label: '大于等于', types: ['number'] },
  { value: 'gt', label: '大于', types: ['number'] },
  { value: 'lte', label: '小于等于', types: ['number'] },
  { value: 'lt', label: '小于', types: ['number'] },
  { value: 'contains', label: '包含文字', types: ['string'] },
];

export function getOperatorLabel(op: ConditionOperator): string {
  return CONDITION_OPERATOR_OPTIONS.find((item) => item.value === op)?.label || '等于';
}

export function getAllowedOperatorsForType(
  valueType: FlowDataFieldOption['valueType']
): Array<{ value: ConditionOperator; label: string }> {
  return CONDITION_OPERATOR_OPTIONS.filter((op) => op.types.includes(valueType)).map((op) => ({
    value: op.value,
    label: op.label,
  }));
}

export function buildFlowDataFields(
  flow: ActivityFlow | undefined,
  draft: ActivityDraft,
  excludeNodeId?: string
): FlowDataFieldOption[] {
  const fields: FlowDataFieldOption[] = [
    // 1. User status
    {
      key: 'user.registered',
      label: '用户是否已报名',
      group: '当前用户状态',
      valueType: 'boolean',
      enumOptions: [
        { value: 'true', label: '是（已报名）' },
        { value: 'false', label: '否（未报名）' },
      ],
      defaultValue: 'true',
    },
    {
      key: 'user.checkedInToday',
      label: '今日是否已签到',
      group: '当前用户状态',
      valueType: 'boolean',
      enumOptions: [
        { value: 'true', label: '是（今日已签）' },
        { value: 'false', label: '否（今日未签）' },
      ],
      defaultValue: 'false',
    },
    {
      key: 'user.checkinStreak',
      label: '连续签到天数',
      group: '当前用户状态',
      valueType: 'number',
      defaultValue: '1',
    },
    {
      key: 'user.participationCount',
      label: '累计参与次数',
      group: '当前用户状态',
      valueType: 'number',
      defaultValue: '1',
    },
    {
      key: 'user.assistCount',
      label: '累计获得好友助力次数',
      group: '当前用户状态',
      valueType: 'number',
      defaultValue: '1',
    },
    {
      key: 'user.teamName',
      label: '用户所属战队名称',
      group: '当前用户状态',
      valueType: 'string',
      defaultValue: '红队',
    },
    {
      key: 'user.nickname',
      label: '当前用户昵称',
      group: '当前用户状态',
      valueType: 'string',
      defaultValue: '',
    },
  ];

  // 2. Activity assets
  for (const asset of draft.assets) {
    fields.push({
      key: `asset:${asset.id}:available_balance`,
      label: `资产「${asset.name}」当前可用余额`,
      group: '活动资产账本',
      valueType: 'number',
      defaultValue: '1',
    });
    fields.push({
      key: `asset:${asset.id}:total_earned`,
      label: `资产「${asset.name}」累计获得总量`,
      group: '活动资产账本',
      valueType: 'number',
      defaultValue: '1',
    });
  }

  // 3. Last step result
  fields.push(
    {
      key: 'last.statusText',
      label: '上一步节点执行状态',
      group: '上一步执行结果',
      valueType: 'enum',
      enumOptions: [
        { value: '执行成功', label: '执行成功' },
        { value: '执行失败', label: '执行失败' },
        { value: '条件满足', label: '条件满足' },
        { value: '条件不满足', label: '条件不满足' },
      ],
      defaultValue: '执行成功',
    },
    {
      key: 'last.message',
      label: '上一步节点结果说明',
      group: '上一步执行结果',
      valueType: 'string',
      defaultValue: '',
    },
    {
      key: 'last.wonPrize',
      label: '上一步抽中奖品名称',
      group: '上一步执行结果',
      valueType: 'string',
      defaultValue: '',
    }
  );

  // 4. Every node in the current flow
  const flowNodes: FlowNode[] = (flow?.nodes || []).filter((n) => n.id !== excludeNodeId);
  for (const node of flowNodes) {
    if (node.category === 'trigger') continue;

    fields.push({
      key: `node:${node.id}.statusText`,
      label: `节点「${node.title}」执行状态`,
      group: '流程内节点数据',
      valueType: 'enum',
      enumOptions:
        node.category === 'condition'
          ? [
              { value: '条件满足', label: '条件满足' },
              { value: '条件不满足', label: '条件不满足' },
            ]
          : [
              { value: '执行成功', label: '执行成功' },
              { value: '执行失败', label: '执行失败' },
            ],
      defaultValue: node.category === 'condition' ? '条件满足' : '执行成功',
    });

    fields.push({
      key: `node:${node.id}.message`,
      label: `节点「${node.title}」输出文案`,
      group: '流程内节点数据',
      valueType: 'string',
      defaultValue: '',
    });

    if (node.subType === 'lottery_draw') {
      fields.push({
        key: `node:${node.id}.wonPrize`,
        label: `节点「${node.title}」中奖奖品名称`,
        group: '流程内节点数据',
        valueType: 'string',
        defaultValue: '',
      });
    } else if (node.subType === 'update_leaderboard') {
      fields.push(
        {
          key: `node:${node.id}.rank`,
          label: `节点「${node.title}」当前榜单排名`,
          group: '流程内节点数据',
          valueType: 'number',
          defaultValue: '3',
        },
        {
          key: `node:${node.id}.score`,
          label: `节点「${node.title}」最新榜单分值`,
          group: '流程内节点数据',
          valueType: 'number',
          defaultValue: '10',
        }
      );
    } else if (
      node.subType === 'grant_asset' ||
      node.subType === 'deduct_asset' ||
      node.subType === 'register_activity' ||
      node.subType === 'participate_activity' ||
      node.subType === 'daily_checkin' ||
      node.subType === 'invite_assist' ||
      node.subType === 'external_reward'
    ) {
      fields.push(
        {
          key: `node:${node.id}.delta`,
          label: `节点「${node.title}」变动资产数量`,
          group: '流程内节点数据',
          valueType: 'number',
          defaultValue: '1',
        },
        {
          key: `node:${node.id}.assetName`,
          label: `节点「${node.title}」涉及资产名称`,
          group: '流程内节点数据',
          valueType: 'string',
          defaultValue: '',
        }
      );
    } else if (node.subType === 'join_team') {
      fields.push({
        key: `node:${node.id}.teamName`,
        label: `节点「${node.title}」加入的战队名称`,
        group: '流程内节点数据',
        valueType: 'string',
        defaultValue: '',
      });
    }
  }

  // 5. External event context
  fields.push(
    {
      key: 'event.type',
      label: '外部触发事件类型',
      group: '外部事件参数',
      valueType: 'string',
      defaultValue: 'ORDER_PAID',
    },
    {
      key: 'event.payload.amount',
      label: '外部事件订单金额',
      group: '外部事件参数',
      valueType: 'number',
      defaultValue: '99',
    },
    {
      key: 'event.payload.inviterId',
      label: '外部事件邀请人标识',
      group: '外部事件参数',
      valueType: 'string',
      defaultValue: '',
    }
  );

  return fields;
}

export function formatRuleValueChinese(
  field: FlowDataFieldOption | undefined,
  rawValue: string
): string {
  if (!field) return rawValue || '（空）';
  if (field.enumOptions) {
    const matched = field.enumOptions.find((opt) => opt.value === rawValue);
    if (matched) return matched.label;
  }
  return rawValue === '' ? '（空）' : rawValue;
}

export function formatConditionRuleChinese(
  rule: ConditionRule,
  fields: FlowDataFieldOption[]
): string {
  const field = fields.find((f) => f.key === rule.fieldKey);
  const label = field?.label || '流程数据项';
  const opLabel = getOperatorLabel(rule.operator);
  const valLabel = formatRuleValueChinese(field, rule.value);
  return `${label} ${opLabel} ${valLabel}`;
}

export interface ConditionEvalRuntimeContext {
  user: SandboxUser;
  event?: {
    type?: string;
    payload?: Record<string, unknown>;
  };
  last?: Record<string, unknown>;
  nodeOutputs: Record<string, Record<string, unknown>>;
}

function resolveFieldValue(
  fieldKey: string,
  ctx: ConditionEvalRuntimeContext
): unknown {
  if (fieldKey.startsWith('asset:')) {
    const parts = fieldKey.split(':');
    const assetId = parts[1];
    const metric = parts[2] === 'total_earned' ? 'total_earned' : 'available_balance';
    const entry = ctx.user.accounts[assetId];
    return entry ? entry[metric] : 0;
  }

  if (fieldKey.startsWith('node:')) {
    const rest = fieldKey.slice('node:'.length);
    const dotIdx = rest.indexOf('.');
    if (dotIdx > 0) {
      const nodeId = rest.slice(0, dotIdx);
      const prop = rest.slice(dotIdx + 1);
      const data = ctx.nodeOutputs[nodeId];
      if (!data) return undefined;
      return data[prop];
    }
    return undefined;
  }

  if (fieldKey.startsWith('last.')) {
    const prop = fieldKey.slice('last.'.length);
    return ctx.last ? ctx.last[prop] : undefined;
  }

  if (fieldKey.startsWith('user.')) {
    const prop = fieldKey.slice('user.'.length);
    const record = ctx.user as unknown as Record<string, unknown>;
    return record[prop];
  }

  if (fieldKey === 'event.type') {
    return ctx.event?.type ?? '';
  }

  if (fieldKey.startsWith('event.payload.')) {
    const prop = fieldKey.slice('event.payload.'.length);
    return ctx.event?.payload?.[prop];
  }

  return undefined;
}

function formatActualValueChinese(
  field: FlowDataFieldOption | undefined,
  actual: unknown
): string {
  if (actual === undefined || actual === null || actual === '') return '未产生/空';
  if (field?.valueType === 'boolean') {
    const boolStr = String(Boolean(actual));
    return formatRuleValueChinese(field, boolStr);
  }
  return String(actual);
}

export function evaluateConditionRules(
  rules: ConditionRule[],
  logic: 'all' | 'any',
  ctx: ConditionEvalRuntimeContext,
  flow: ActivityFlow,
  draft: ActivityDraft
): { passed: boolean; summary: string; details: string[] } {
  if (!rules || rules.length === 0) {
    return { passed: true, summary: '无前置条件限制', details: [] };
  }

  const fields = buildFlowDataFields(flow, draft);
  const results: Array<{ ok: boolean; text: string }> = [];

  for (const rule of rules) {
    const field = fields.find((f) => f.key === rule.fieldKey);
    const actual = resolveFieldValue(rule.fieldKey, ctx);
    const expectedRaw = rule.value ?? '';
    let ok = false;

    if (field?.valueType === 'boolean') {
      const actualBool = actual === true || String(actual).toLowerCase() === 'true';
      const expectedBool = expectedRaw.toLowerCase() === 'true';
      ok = rule.operator === 'neq' ? actualBool !== expectedBool : actualBool === expectedBool;
    } else if (field?.valueType === 'number') {
      const actualNum = Number(actual ?? 0);
      const expectedNum = Number(expectedRaw);
      if (Number.isNaN(actualNum) || Number.isNaN(expectedNum)) {
        ok = false;
      } else {
        switch (rule.operator) {
          case 'eq':
            ok = actualNum === expectedNum;
            break;
          case 'neq':
            ok = actualNum !== expectedNum;
            break;
          case 'gte':
            ok = actualNum >= expectedNum;
            break;
          case 'gt':
            ok = actualNum > expectedNum;
            break;
          case 'lte':
            ok = actualNum <= expectedNum;
            break;
          case 'lt':
            ok = actualNum < expectedNum;
            break;
          default:
            ok = actualNum === expectedNum;
        }
      }
    } else {
      const actualStr = actual === undefined || actual === null ? '' : String(actual);
      switch (rule.operator) {
        case 'eq':
          ok = actualStr === expectedRaw;
          break;
        case 'neq':
          ok = actualStr !== expectedRaw;
          break;
        case 'contains':
          ok = actualStr.includes(expectedRaw);
          break;
        case 'gte':
          ok = Number(actualStr) >= Number(expectedRaw);
          break;
        case 'gt':
          ok = Number(actualStr) > Number(expectedRaw);
          break;
        case 'lte':
          ok = Number(actualStr) <= Number(expectedRaw);
          break;
        case 'lt':
          ok = Number(actualStr) < Number(expectedRaw);
          break;
      }
    }

    const ruleDesc = formatConditionRuleChinese(rule, fields);
    const actualDesc = formatActualValueChinese(field, actual);
    results.push({
      ok,
      text: `${ok ? '✓' : '✕'} ${ruleDesc}（当前值：${actualDesc}）`,
    });
  }

  const passed =
    logic === 'any' ? results.some((r) => r.ok) : results.every((r) => r.ok);
  const modeLabel = logic === 'any' ? '满足任一条件' : '需全部满足';
  const passedCount = results.filter((r) => r.ok).length;

  return {
    passed,
    summary: passed
      ? `条件通过（${modeLabel}，已满足 ${passedCount}/${results.length} 项）`
      : `条件未满足（${modeLabel}，仅满足 ${passedCount}/${results.length} 项）`,
    details: results.map((r) => r.text),
  };
}
