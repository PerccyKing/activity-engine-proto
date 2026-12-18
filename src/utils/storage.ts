import {
  ActivityCanvas,
  ActivityDraft,
  ActivityRecord,
  AssetDefinition,
  BlockLayout,
  FlowNode,
  PageBlock,
  TraceRecord,
  TriggerElementOption,
  UiTargetElementOption,
} from '../types/engine';

const ACTIVITIES_KEY = 'activity_engine_records_v1';
const TRACES_KEY = 'activity_engine_traces_v1';

export function createUid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return iso;
  }
}

export function generateActivityId(existing: ActivityRecord[]): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prefix = `ACT-${ym}-`;
  let maxSeq = 0;
  for (const act of existing) {
    if (act.id.startsWith(prefix)) {
      const num = parseInt(act.id.slice(prefix.length), 10);
      if (!Number.isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function loadActivities(): ActivityRecord[] {
  try {
    const raw = localStorage.getItem(ACTIVITIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveActivities(records: ActivityRecord[]): void {
  try {
    localStorage.setItem(ACTIVITIES_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadTraces(): TraceRecord[] {
  try {
    const raw = localStorage.getItem(TRACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTraces(traces: TraceRecord[]): void {
  try {
    // Keep most recent 200 traces
    localStorage.setItem(TRACES_KEY, JSON.stringify(traces.slice(0, 200)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function createBlankCanvas(name: string, kind: 'page' | 'modal' | 'drawer', isDefault = false, index = 0): ActivityCanvas {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return {
    id: createUid(kind),
    name,
    kind,
    isDefault: kind === 'page' ? isDefault : false,
    desktopLayout: 'centered',
    backgroundColor: '#FFFFFF',
    topologyPos: {
      x: 64 + col * 300,
      y: 64 + row * 220,
    },
    blocks: [],
  };
}

export function createBlankActivity(name: string, existing: ActivityRecord[]): ActivityRecord {
  const now = new Date().toISOString();
  const id = generateActivityId(existing);
  const homePage = createBlankCanvas('活动主会场', 'page', true, 0);

  return {
    id,
    name: name.trim(),
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    draft: {
      canvases: [homePage],
      flows: [
        {
          id: createUid('flow'),
          name: '主流程',
          nodes: [],
          edges: [],
        },
      ],
      assets: [],
    },
    publishedSnapshot: null,
  };
}

export function duplicateActivity(source: ActivityRecord, existing: ActivityRecord[]): ActivityRecord {
  const now = new Date().toISOString();
  const newId = generateActivityId(existing);
  const clonedDraft: ActivityDraft = JSON.parse(JSON.stringify(source.draft));

  // Reset all asset issued counters to zero so duplicated logic starts clean
  clonedDraft.assets = clonedDraft.assets.map((asset: AssetDefinition) => ({
    ...asset,
    issuedCount: 0,
    createdAt: now,
  }));

  return {
    id: newId,
    name: `${source.name}（副本）`,
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    draft: clonedDraft,
    publishedSnapshot: null,
  };
}

export function collectTriggerElements(draft: ActivityDraft): TriggerElementOption[] {
  const options: TriggerElementOption[] = [];
  for (const canvas of draft.canvases) {
    for (const block of canvas.blocks) {
      if (block.interaction?.actionType === 'trigger_flow') {
        const fallbackLabel =
          block.buttonText ||
          block.metricLabel ||
          block.progressTitle ||
          block.repeaterTitle ||
          (block.text ? block.text.slice(0, 14) : '') ||
          BLOCK_TYPE_NAMES[block.type] ||
          '页面元素';
        options.push({
          elementId: block.id,
          canvasId: canvas.id,
          canvasName: canvas.name,
          canvasKind: canvas.kind,
          label: block.interaction.triggerLabel || fallbackLabel,
          sourceType: 'button',
        });
      }
      if (block.type === 'poster' && block.overlays) {
        for (const overlay of block.overlays) {
          if (
            (overlay.kind === 'hotspot' || overlay.kind === 'image_button') &&
            overlay.interaction?.actionType === 'trigger_flow'
          ) {
            options.push({
              elementId: overlay.id,
              canvasId: canvas.id,
              canvasName: canvas.name,
              canvasKind: canvas.kind,
              label: overlay.interaction.triggerLabel || overlay.label || '海报触发热区',
              sourceType: overlay.kind === 'hotspot' ? 'hotspot' : 'image_button',
            });
          }
        }
      }
    }
  }
  return options;
}

const BLOCK_TYPE_NAMES: Record<PageBlock['type'], string> = {
  heading: '标题',
  paragraph: '正文',
  rich_text: '富文本',
  divider: '分割线',
  columns: '双栏卡片',
  image: '图片',
  dynamic_metric: '动态数值',
  progress_bar: '进度条',
  action_button: '交互按钮',
  repeater: '动态列表',
  poster: '视觉海报',
};

export function collectUiTargetElements(draft: ActivityDraft): UiTargetElementOption[] {
  const options: UiTargetElementOption[] = [];
  for (const canvas of draft.canvases) {
    for (const block of canvas.blocks) {
      const label =
        block.buttonText ||
        block.metricLabel ||
        block.progressTitle ||
        block.repeaterTitle ||
        (block.text ? block.text.replace(/\{\{[^}]+\}\}/g, '').trim().slice(0, 18) : '') ||
        block.imageAlt ||
        BLOCK_TYPE_NAMES[block.type];
      options.push({
        elementId: block.id,
        canvasId: canvas.id,
        canvasName: canvas.name,
        canvasKind: canvas.kind,
        label: label || BLOCK_TYPE_NAMES[block.type],
        elementTypeLabel: BLOCK_TYPE_NAMES[block.type],
      });
      if (block.type === 'poster' && block.overlays) {
        for (const ov of block.overlays) {
          options.push({
            elementId: ov.id,
            canvasId: canvas.id,
            canvasName: canvas.name,
            canvasKind: canvas.kind,
            label: ov.label || (ov.kind === 'live_badge' ? '海报悬浮数值' : '海报热区/按钮'),
            elementTypeLabel:
              ov.kind === 'live_badge'
                ? '海报数值'
                : ov.kind === 'hotspot'
                ? '海报热区'
                : '海报贴图按钮',
          });
        }
      }
    }
  }
  return options;
}

export interface AssetReferenceItem {
  kind: 'page_element' | 'flow_component';
  locationId: string; // canvasId or flowId
  targetId: string; // blockId or nodeId
  label: string;
  detail: string;
}

export function collectAssetReferences(draft: ActivityDraft): Record<string, AssetReferenceItem[]> {
  const refs: Record<string, AssetReferenceItem[]> = {};
  const addRef = (assetId: string | undefined, item: AssetReferenceItem) => {
    if (!assetId) return;
    if (!refs[assetId]) refs[assetId] = [];
    refs[assetId].push(item);
  };

  // Scan pages & modals/drawers
  for (const canvas of draft.canvases) {
    const kindLabel = canvas.kind === 'page' ? '页面' : canvas.kind === 'modal' ? '弹窗' : '抽屉';
    for (const block of canvas.blocks) {
      if (
        (block.type === 'heading' || block.type === 'paragraph' || block.type === 'rich_text') &&
        (block.text || block.richHtml)
      ) {
        const scanSource = `${block.text || ''} ${block.richHtml || ''}`;
        const regex = /\{\{asset:([^:}]+):(available_balance|total_earned)\}\}/g;
        let match: RegExpExecArray | null;
        const seenKeys = new Set<string>();
        while ((match = regex.exec(scanSource)) !== null) {
          const dedupeKey = `${match[1]}:${match[2]}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);
          addRef(match[1], {
            kind: 'page_element',
            locationId: canvas.id,
            targetId: block.id,
            label: `${kindLabel}「${canvas.name}」`,
            detail: `行内动态文本（${match[2] === 'available_balance' ? '可用余额' : '累计获得'}）`,
          });
        }
      }
      if (block.type === 'dynamic_metric' && block.assetId) {
        addRef(block.assetId, {
          kind: 'page_element',
          locationId: canvas.id,
          targetId: block.id,
          label: `${kindLabel}「${canvas.name}」`,
          detail: `动态数值卡片「${block.metricLabel || '数值'}」`,
        });
      }
      if (block.type === 'progress_bar' && block.assetId) {
        addRef(block.assetId, {
          kind: 'page_element',
          locationId: canvas.id,
          targetId: block.id,
          label: `${kindLabel}「${canvas.name}」`,
          detail: `进度条「${block.progressTitle || '进度'}」`,
        });
      }
      if (block.type === 'repeater' && block.repeaterScoreAssetId) {
        addRef(block.repeaterScoreAssetId, {
          kind: 'page_element',
          locationId: canvas.id,
          targetId: block.id,
          label: `${kindLabel}「${canvas.name}」`,
          detail: `动态列表「${block.repeaterTitle || '列表'}」`,
        });
      }
      if (block.type === 'poster' && block.overlays) {
        for (const overlay of block.overlays) {
          if (overlay.kind === 'live_badge' && overlay.assetId) {
            addRef(overlay.assetId, {
              kind: 'page_element',
              locationId: canvas.id,
              targetId: block.id,
              label: `${kindLabel}「${canvas.name}」`,
              detail: `海报悬浮数值「${overlay.label}」`,
            });
          }
        }
      }
    }
  }

  // Scan flows
  for (const flow of draft.flows) {
    for (const node of flow.nodes) {
      const c = node.config;
      if (node.subType === 'asset_balance' && c.assetId) {
        addRef(c.assetId, {
          kind: 'flow_component',
          locationId: flow.id,
          targetId: node.id,
          label: `流程「${flow.name}」`,
          detail: `条件校验「${node.title}」`,
        });
      }
      if (node.subType === 'grant_asset' && c.assetId) {
        addRef(c.assetId, {
          kind: 'flow_component',
          locationId: flow.id,
          targetId: node.id,
          label: `流程「${flow.name}」`,
          detail: `发放组件「${node.title}」`,
        });
      }
      if (node.subType === 'deduct_asset' && c.assetId) {
        addRef(c.assetId, {
          kind: 'flow_component',
          locationId: flow.id,
          targetId: node.id,
          label: `流程「${flow.name}」`,
          detail: `扣减组件「${node.title}」`,
        });
      }
      if (node.subType === 'external_reward' && c.rewardAssetId) {
        addRef(c.rewardAssetId, {
          kind: 'flow_component',
          locationId: flow.id,
          targetId: node.id,
          label: `流程「${flow.name}」`,
          detail: `外部权益发奖「${node.title}」`,
        });
      }
      if (
        (node.subType === 'register_activity' ||
          node.subType === 'participate_activity' ||
          node.subType === 'daily_checkin' ||
          node.subType === 'invite_assist') &&
        c.bonusAssetId
      ) {
        addRef(c.bonusAssetId, {
          kind: 'flow_component',
          locationId: flow.id,
          targetId: node.id,
          label: `流程「${flow.name}」`,
          detail: `奖励发放「${node.title}」`,
        });
      }
      if (node.subType === 'participate_activity' && c.costAssetId) {
        addRef(c.costAssetId, {
          kind: 'flow_component',
          locationId: flow.id,
          targetId: node.id,
          label: `流程「${flow.name}」`,
          detail: `参与消耗「${node.title}」`,
        });
      }
      if (node.subType === 'update_ui_state' && c.uiTextTemplate) {
        const regex = /\{\{asset:([^:}]+):(available_balance|total_earned)\}\}/g;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(c.uiTextTemplate)) !== null) {
          addRef(match[1], {
            kind: 'flow_component',
            locationId: flow.id,
            targetId: node.id,
            label: `流程「${flow.name}」`,
            detail: `UI文案绑定「${node.title}」`,
          });
        }
      }
      if (node.subType === 'update_leaderboard' && c.assetId) {
        addRef(c.assetId, {
          kind: 'flow_component',
          locationId: flow.id,
          targetId: node.id,
          label: `流程「${flow.name}」`,
          detail: `排行榜更新「${node.title}」`,
        });
      }
      if (node.subType === 'lottery_draw') {
        if (c.requireAssetId) {
          addRef(c.requireAssetId, {
            kind: 'flow_component',
            locationId: flow.id,
            targetId: node.id,
            label: `流程「${flow.name}」`,
            detail: `抽奖门槛「${node.title}」`,
          });
        }
        if (c.costAssetId) {
          addRef(c.costAssetId, {
            kind: 'flow_component',
            locationId: flow.id,
            targetId: node.id,
            label: `流程「${flow.name}」`,
            detail: `抽奖消耗「${node.title}」`,
          });
        }
        if (c.poolAssetId) {
          addRef(c.poolAssetId, {
            kind: 'flow_component',
            locationId: flow.id,
            targetId: node.id,
            label: `流程「${flow.name}」`,
            detail: `奖池瓜分资产「${node.title}」`,
          });
        }
        for (const rule of c.weightRules || []) {
          addRef(rule.assetId, {
            kind: 'flow_component',
            locationId: flow.id,
            targetId: node.id,
            label: `流程「${flow.name}」`,
            detail: `抽奖权重（${rule.metricField === 'available_balance' ? '可用余额' : '累计获得'}）`,
          });
        }
        for (const prize of c.prizes || []) {
          if (prize.assetId) {
            addRef(prize.assetId, {
              kind: 'flow_component',
              locationId: flow.id,
              targetId: node.id,
              label: `流程「${flow.name}」`,
              detail: `奖项奖品「${prize.name}」`,
            });
          }
        }
      }
    }
  }

  return refs;
}

export function findBoundFlowForElement(
  draft: ActivityDraft,
  elementId: string
): { flowId: string; flowName: string; node: FlowNode } | null {
  for (const flow of draft.flows) {
    for (const node of flow.nodes) {
      if (node.category === 'trigger' && node.subType === 'page_click' && node.config.triggerElementId === elementId) {
        return { flowId: flow.id, flowName: flow.name, node };
      }
    }
  }
  return null;
}

export function getDefaultBlockDimensions(type: PageBlock['type']): { w: number; h: number } {
  switch (type) {
    case 'heading':
      return { w: 84, h: 52 };
    case 'paragraph':
      return { w: 84, h: 78 };
    case 'rich_text':
      return { w: 90, h: 140 };
    case 'divider':
      return { w: 88, h: 28 };
    case 'columns':
      return { w: 92, h: 120 };
    case 'image':
      return { w: 88, h: 180 };
    case 'dynamic_metric':
      return { w: 54, h: 96 };
    case 'progress_bar':
      return { w: 88, h: 74 };
    case 'action_button':
      return { w: 66, h: 52 };
    case 'repeater':
      return { w: 92, h: 180 };
    case 'poster':
      return { w: 92, h: 320 };
  }
}

export function resolveBlockLayout(block: PageBlock, index: number): BlockLayout {
  if (block.layout) return block.layout;
  const dims = getDefaultBlockDimensions(block.type);
  const x = Math.round(((100 - dims.w) / 2) * 10) / 10;
  return {
    x,
    y: 24 + index * 104,
    w: dims.w,
    h: block.type === 'poster' ? block.posterHeight || dims.h : dims.h,
    zIndex: index + 1,
  };
}

export function computeCanvasHeight(blocks: PageBlock[], minBase = 620): number {
  let maxBottom = minBase;
  blocks.forEach((b, idx) => {
    const l = resolveBlockLayout(b, idx);
    const bottom = l.y + l.h + 96;
    if (bottom > maxBottom) maxBottom = bottom;
  });
  return maxBottom;
}

export function computeElasticOverlayHeight(
  blocks: PageBlock[],
  bottomPadding = 32,
  emptyHeight = 140
): number {
  if (blocks.length === 0) return emptyHeight;
  let maxBottom = 0;
  blocks.forEach((b, idx) => {
    const l = resolveBlockLayout(b, idx);
    const bottom = l.y + l.h + bottomPadding;
    if (bottom > maxBottom) maxBottom = bottom;
  });
  return Math.max(96, maxBottom);
}

export interface CanvasFlowLink {
  id: string;
  sourceCanvasId: string;
  sourceBlockId: string;
  sourceOverlayId?: string;
  sourceElementId: string;
  sourceLabel: string;
  targetCanvasId: string;
  kind: 'navigate' | 'overlay';
  viaFlow: boolean;
  flowId?: string;
  flowName?: string;
  branchNote?: string;
}

export function collectCanvasFlowLinks(draft: ActivityDraft): CanvasFlowLink[] {
  const links: CanvasFlowLink[] = [];
  const seenKey = new Set<string>();

  // Index all UI elements (blocks and poster overlays) across all canvases
  const elementMeta = new Map<
    string,
    { canvasId: string; blockId: string; overlayId?: string; label: string }
  >();

  for (const canvas of draft.canvases) {
    for (const blk of canvas.blocks) {
      const blkLabel =
        blk.buttonText ||
        blk.text ||
        blk.metricLabel ||
        blk.progressTitle ||
        blk.repeaterTitle ||
        blk.imageAlt ||
        '页面元素';
      elementMeta.set(blk.id, {
        canvasId: canvas.id,
        blockId: blk.id,
        label: blkLabel,
      });

      // Legacy direct interaction on block
      if (
        blk.interaction &&
        (blk.interaction.actionType === 'navigate_page' ||
          blk.interaction.actionType === 'open_overlay') &&
        blk.interaction.targetCanvasId &&
        draft.canvases.some((c) => c.id === blk.interaction?.targetCanvasId)
      ) {
        const kind = blk.interaction.actionType === 'navigate_page' ? 'navigate' : 'overlay';
        const dedup = `direct:${blk.id}:${blk.interaction.targetCanvasId}:${kind}`;
        if (!seenKey.has(dedup)) {
          seenKey.add(dedup);
          links.push({
            id: dedup,
            sourceCanvasId: canvas.id,
            sourceBlockId: blk.id,
            sourceElementId: blk.id,
            sourceLabel: blkLabel,
            targetCanvasId: blk.interaction.targetCanvasId,
            kind,
            viaFlow: false,
          });
        }
      }

      for (const ov of blk.overlays || []) {
        const ovLabel = ov.label || '海报热区';
        elementMeta.set(ov.id, {
          canvasId: canvas.id,
          blockId: blk.id,
          overlayId: ov.id,
          label: ovLabel,
        });

        // Legacy direct interaction on poster overlay
        if (
          (ov.interaction.actionType === 'navigate_page' ||
            ov.interaction.actionType === 'open_overlay') &&
          ov.interaction.targetCanvasId &&
          draft.canvases.some((c) => c.id === ov.interaction.targetCanvasId)
        ) {
          const kind = ov.interaction.actionType === 'navigate_page' ? 'navigate' : 'overlay';
          const dedup = `direct:${ov.id}:${ov.interaction.targetCanvasId}:${kind}`;
          if (!seenKey.has(dedup)) {
            seenKey.add(dedup);
            links.push({
              id: dedup,
              sourceCanvasId: canvas.id,
              sourceBlockId: blk.id,
              sourceOverlayId: ov.id,
              sourceElementId: ov.id,
              sourceLabel: ovLabel,
              targetCanvasId: ov.interaction.targetCanvasId,
              kind,
              viaFlow: false,
            });
          }
        }
      }
    }
  }

  // Discover flow-bound transitions: page_click trigger -> downstream open_overlay / navigate_page
  for (const flow of draft.flows) {
    const triggers = flow.nodes.filter(
      (n) => n.category === 'trigger' && n.subType === 'page_click' && n.config.triggerElementId
    );
    for (const trig of triggers) {
      const meta = elementMeta.get(trig.config.triggerElementId || '');
      if (!meta) continue;

      const visited = new Set<string>([trig.id]);
      const queue: Array<{ nodeId: string; branchNote?: string }> = [{ nodeId: trig.id }];

      while (queue.length > 0) {
        const cur = queue.shift()!;
        const outEdges = flow.edges.filter((e) => e.source === cur.nodeId);
        for (const edge of outEdges) {
          const nextNode = flow.nodes.find((n) => n.id === edge.target);
          if (!nextNode) continue;

          let nextBranchNote = cur.branchNote;
          if (!nextBranchNote && edge.branch === 'false') {
            nextBranchNote = '失败/不满足时';
          } else if (!nextBranchNote && edge.branch === 'true') {
            nextBranchNote = '成功/满足时';
          }

          if (
            (nextNode.subType === 'open_overlay' || nextNode.subType === 'navigate_page') &&
            nextNode.config.targetCanvasId &&
            draft.canvases.some((c) => c.id === nextNode.config.targetCanvasId)
          ) {
            const kind = nextNode.subType === 'open_overlay' ? 'overlay' : 'navigate';
            const dedup = `flow:${flow.id}:${meta.blockId}:${meta.overlayId || ''}:${nextNode.config.targetCanvasId}:${kind}`;
            if (!seenKey.has(dedup)) {
              seenKey.add(dedup);
              links.push({
                id: dedup,
                sourceCanvasId: meta.canvasId,
                sourceBlockId: meta.blockId,
                sourceOverlayId: meta.overlayId,
                sourceElementId: trig.config.triggerElementId!,
                sourceLabel: meta.label,
                targetCanvasId: nextNode.config.targetCanvasId,
                kind,
                viaFlow: true,
                flowId: flow.id,
                flowName: flow.name,
                branchNote: nextBranchNote,
              });
            }
          }

          if (!visited.has(nextNode.id)) {
            visited.add(nextNode.id);
            queue.push({ nodeId: nextNode.id, branchNote: nextBranchNote });
          }
        }
      }
    }
  }

  return links;
}


