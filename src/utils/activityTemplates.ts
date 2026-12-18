import {
  ActivityDraft,
  ActivityRecord,
  AssetDefinition,
} from '../types/engine';
import { createUid, generateActivityId } from './storage';

export interface ActivityTemplateMeta {
  id: string;
  name: string;
  category: string;
  description: string;
  accentColor: string;
  highlights: string[];
  buildDraft: (nowIso: string) => ActivityDraft;
}

function buildDailyCheckinDraft(now: string): ActivityDraft {
  const assetPointsId = createUid('ast');
  const assetCouponId = createUid('ast');

  const homePageId = createUid('page');
  const rulesModalId = createUid('modal');
  const rewardModalId = createUid('modal');

  const blkTitleId = createUid('blk');
  const blkMetricId = createUid('blk');
  const blkProgressId = createUid('blk');
  const blkCheckinBtnId = createUid('blk');
  const blkRedeemBtnId = createUid('blk');
  const blkRuleBtnId = createUid('blk');

  const assets: AssetDefinition[] = [
    {
      id: assetPointsId,
      name: '签到积分',
      category: 'numeric',
      unit: '分',
      totalStock: null,
      issuedCount: 0,
      perUserLimit: null,
      createdAt: now,
    },
    {
      id: assetCouponId,
      name: '20元满减礼券',
      category: 'external_reward',
      unit: '张',
      totalStock: 5000,
      issuedCount: 0,
      perUserLimit: 3,
      externalCode: 'COUPON_CHECKIN_20',
      createdAt: now,
    },
  ];

  // Flow 1: 每日签到领积分
  const f1TriggerId = createUid('node');
  const f1CheckinId = createUid('node');
  const f1UiId = createUid('node');
  const f1ToastOkId = createUid('node');
  const f1ToastFailId = createUid('node');

  // Flow 2: 积分兑换礼券
  const f2TriggerId = createUid('node');
  const f2DeductId = createUid('node');
  const f2GrantCouponId = createUid('node');
  const f2OpenRewardId = createUid('node');
  const f2ToastFailId = createUid('node');

  // Flow 3: 查看活动规则弹窗
  const f3TriggerId = createUid('node');
  const f3OpenRulesId = createUid('node');

  return {
    assets,
    canvases: [
      {
        id: homePageId,
        name: '每日签到主会场',
        kind: 'page',
        isDefault: true,
        desktopLayout: 'centered',
        backgroundColor: '#F8FAFC',
        topologyPos: { x: 64, y: 80 },
        blocks: [
          {
            id: blkTitleId,
            type: 'heading',
            level: 1,
            text: '每日签到领积分 · 满 60 分兑 20 元礼券',
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 12,
              backgroundColor: '#EFF6FF',
              textColor: '#1E3A8A',
              fontSize: 18,
              textAlign: 'center',
            },
            layout: { x: 4, y: 18, w: 92, h: 64, zIndex: 1 },
          },
          {
            id: blkMetricId,
            type: 'dynamic_metric',
            metricLabel: '我的可用签到积分',
            assetId: assetPointsId,
            metricField: 'available_balance',
            style: {
              paddingY: 14,
              paddingX: 16,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              textColor: '#0F172A',
              fontSize: 15,
              textAlign: 'center',
            },
            layout: { x: 4, y: 96, w: 92, h: 92, zIndex: 2 },
          },
          {
            id: blkProgressId,
            type: 'progress_bar',
            progressTitle: '兑换 20 元礼券目标进度（60 分达标）',
            assetId: assetPointsId,
            metricField: 'available_balance',
            progressTarget: 60,
            progressColor: '#2563EB',
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              textColor: '#0F172A',
              fontSize: 14,
              textAlign: 'left',
            },
            layout: { x: 4, y: 202, w: 92, h: 82, zIndex: 3 },
          },
          {
            id: blkCheckinBtnId,
            type: 'action_button',
            buttonText: '立即签到领 +20 积分',
            buttonBgColor: '#2563EB',
            buttonTextColor: '#FFFFFF',
            interaction: {
              actionType: 'trigger_flow',
              triggerLabel: '点击「立即签到」',
            },
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 12,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 15,
              textAlign: 'center',
            },
            layout: { x: 8, y: 304, w: 84, h: 52, zIndex: 4 },
          },
          {
            id: blkRedeemBtnId,
            type: 'action_button',
            buttonText: '消耗 60 积分兑换 20 元礼券',
            buttonBgColor: '#0F766E',
            buttonTextColor: '#FFFFFF',
            interaction: {
              actionType: 'trigger_flow',
              triggerLabel: '点击「积分兑换礼券」',
            },
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 12,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 14,
              textAlign: 'center',
            },
            layout: { x: 8, y: 370, w: 84, h: 52, zIndex: 5 },
          },
          {
            id: blkRuleBtnId,
            type: 'action_button',
            buttonText: '查看活动规则与兑奖说明',
            buttonBgColor: '#E2E8F0',
            buttonTextColor: '#334155',
            interaction: {
              actionType: 'open_overlay',
              targetCanvasId: rulesModalId,
              triggerLabel: '查看「活动规则说明」',
            },
            style: {
              paddingY: 10,
              paddingX: 14,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'center',
            },
            layout: { x: 18, y: 440, w: 64, h: 44, zIndex: 6 },
          },
        ],
      },
      {
        id: rulesModalId,
        name: '活动规则说明',
        kind: 'modal',
        desktopLayout: 'centered',
        backgroundColor: '#FFFFFF',
        topologyPos: { x: 420, y: 60 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'rich_text',
            text: '每日签到活动规则：1. 每日登录签到立得 20 积分；2. 满 60 积分可兑换 20 元满减礼券；3. 礼券自动发放至账户卡包。',
            richHtml:
              '<p><strong>每日签到活动规则</strong></p><ol><li>活动期间，用户每日点击签到即可领取 <span style="color:#2563EB;font-weight:600">20 积分</span>。</li><li>累计可用积分满 <span style="color:#0F766E;font-weight:600">60 分</span> 时，可一键兑换 <strong>20 元满减礼券</strong>。</li><li>礼券限量 5,000 张，每位用户最多可兑换 3 张，发放后立即生效。</li></ol>',
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 12, w: 92, h: 176, zIndex: 1 },
          },
        ],
      },
      {
        id: rewardModalId,
        name: '达标领奖成功',
        kind: 'modal',
        desktopLayout: 'centered',
        backgroundColor: '#FFFFFF',
        topologyPos: { x: 420, y: 290 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'heading',
            level: 2,
            text: '恭喜！20 元满减礼券已到账',
            style: {
              paddingY: 10,
              paddingX: 14,
              borderRadius: 10,
              backgroundColor: '#ECFDF5',
              textColor: '#047857',
              fontSize: 17,
              textAlign: 'center',
            },
            layout: { x: 6, y: 16, w: 88, h: 50, zIndex: 1 },
          },
          {
            id: createUid('blk'),
            type: 'rich_text',
            text: '已扣除 60 积分并自动下发 20 元满减礼券，当前剩余可用积分请以账户为准。',
            richHtml:
              `<p style="text-align:center">已成功扣除 <strong>60 签到积分</strong>，为您发放 <span style="color:#DC2626;font-weight:600">20元满减礼券 × 1</span>。</p><p style="text-align:center;color:#64748B">当前剩余积分：<span style="color:#2563EB;font-weight:600">{{asset:${assetPointsId}:available_balance}}</span></p>`,
            style: {
              paddingY: 8,
              paddingX: 12,
              borderRadius: 8,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'center',
            },
            layout: { x: 6, y: 80, w: 88, h: 86, zIndex: 2 },
          },
        ],
      },
    ],
    flows: [
      {
        id: createUid('flow'),
        name: '每日签到领积分流程',
        nodes: [
          {
            id: f1TriggerId,
            category: 'trigger',
            subType: 'page_click',
            title: '点击「立即签到」',
            x: 60,
            y: 120,
            config: {
              triggerElementId: blkCheckinBtnId,
              triggerCanvasId: homePageId,
            },
          },
          {
            id: f1CheckinId,
            category: 'action',
            subType: 'daily_checkin',
            title: '每日签到 +20 积分',
            x: 340,
            y: 120,
            config: {
              bonusAssetId: assetPointsId,
              bonusAmount: 20,
            },
          },
          {
            id: f1UiId,
            category: 'action',
            subType: 'update_ui_state',
            title: '按钮变更为「今日已签到」',
            x: 640,
            y: 60,
            config: {
              uiTargetCanvasId: homePageId,
              uiTargetElementId: blkCheckinBtnId,
              uiTextTemplate: '今日已签到 ✓',
              uiBgColor: '#059669',
              uiDisabled: 'disable',
              uiAnimation: 'pulse',
            },
          },
          {
            id: f1ToastOkId,
            category: 'action',
            subType: 'show_toast',
            title: '签到成功提示',
            x: 930,
            y: 60,
            config: {
              toastLevel: 'success',
              toastText: '签到成功！已发放 20 签到积分',
            },
          },
          {
            id: f1ToastFailId,
            category: 'action',
            subType: 'show_toast',
            title: '重复签到提示',
            x: 640,
            y: 220,
            config: {
              toastLevel: 'info',
              toastText: '您今日已完成签到，明天再来吧',
            },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f1TriggerId, target: f1CheckinId, branch: 'default' },
          { id: createUid('edge'), source: f1CheckinId, target: f1UiId, branch: 'true' },
          { id: createUid('edge'), source: f1UiId, target: f1ToastOkId, branch: 'true' },
          { id: createUid('edge'), source: f1CheckinId, target: f1ToastFailId, branch: 'false' },
        ],
      },
      {
        id: createUid('flow'),
        name: '积分兑换礼券流程',
        nodes: [
          {
            id: f2TriggerId,
            category: 'trigger',
            subType: 'page_click',
            title: '点击「积分兑换礼券」',
            x: 60,
            y: 120,
            config: {
              triggerElementId: blkRedeemBtnId,
              triggerCanvasId: homePageId,
            },
          },
          {
            id: f2DeductId,
            category: 'action',
            subType: 'deduct_asset',
            title: '校验并扣减 60 积分',
            x: 340,
            y: 120,
            config: {
              assetId: assetPointsId,
              amount: 60,
              preconditionLogic: 'all',
              preconditions: [
                {
                  id: createUid('cond'),
                  fieldKey: `asset.${assetPointsId}.available_balance`,
                  operator: 'gte',
                  value: '60',
                },
              ],
            },
          },
          {
            id: f2GrantCouponId,
            category: 'action',
            subType: 'external_reward',
            title: '发放 20 元满减礼券',
            x: 640,
            y: 60,
            config: {
              rewardAssetId: assetCouponId,
              rewardAmount: 1,
              rewardChannel: '卡券中心',
            },
          },
          {
            id: f2OpenRewardId,
            category: 'action',
            subType: 'open_overlay',
            title: '唤起「达标领奖成功」弹窗',
            x: 930,
            y: 60,
            config: {
              targetCanvasId: rewardModalId,
            },
          },
          {
            id: f2ToastFailId,
            category: 'action',
            subType: 'show_toast',
            title: '积分不足提示',
            x: 640,
            y: 220,
            config: {
              toastLevel: 'error',
              toastText: '当前可用积分不足 60 分，先去签到攒分吧',
            },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f2TriggerId, target: f2DeductId, branch: 'default' },
          { id: createUid('edge'), source: f2DeductId, target: f2GrantCouponId, branch: 'true' },
          { id: createUid('edge'), source: f2GrantCouponId, target: f2OpenRewardId, branch: 'true' },
          { id: createUid('edge'), source: f2DeductId, target: f2ToastFailId, branch: 'false' },
        ],
      },
      {
        id: createUid('flow'),
        name: '打开活动规则弹窗',
        nodes: [
          {
            id: f3TriggerId,
            category: 'trigger',
            subType: 'page_click',
            title: '查看「活动规则说明」',
            x: 60,
            y: 120,
            config: {
              triggerElementId: blkRuleBtnId,
              triggerCanvasId: homePageId,
            },
          },
          {
            id: f3OpenRulesId,
            category: 'action',
            subType: 'open_overlay',
            title: '唤起「活动规则说明」弹窗',
            x: 340,
            y: 120,
            config: {
              targetCanvasId: rulesModalId,
            },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f3TriggerId, target: f3OpenRulesId, branch: 'default' },
        ],
      },
    ],
  };
}

function buildInviteLotteryDraft(now: string): ActivityDraft {
  const assetLuckyId = createUid('ast');
  const assetChanceId = createUid('ast');
  const assetPrizeId = createUid('ast');

  const homePageId = createUid('page');
  const winModalId = createUid('modal');
  const ruleDrawerId = createUid('drawer');

  const blkRegisterBtnId = createUid('blk');
  const blkAssistBtnId = createUid('blk');
  const blkLotteryBtnId = createUid('blk');
  const blkRuleBtnId = createUid('blk');

  const assets: AssetDefinition[] = [
    {
      id: assetLuckyId,
      name: '幸运值',
      category: 'numeric',
      unit: '点',
      totalStock: null,
      issuedCount: 0,
      perUserLimit: null,
      createdAt: now,
    },
    {
      id: assetChanceId,
      name: '抽奖机会',
      category: 'quota',
      unit: '次',
      totalStock: null,
      issuedCount: 0,
      perUserLimit: 20,
      createdAt: now,
    },
    {
      id: assetPrizeId,
      name: '现金红包券',
      category: 'external_reward',
      unit: '元',
      totalStock: 10000,
      issuedCount: 0,
      perUserLimit: null,
      externalCode: 'RED_PACKET_LUCKY',
      createdAt: now,
    },
  ];

  // Flow 1: 报名领启动礼包
  const f1T = createUid('node');
  const f1Reg = createUid('node');
  const f1Grant = createUid('node');
  const f1Ui = createUid('node');
  const f1Fail = createUid('node');

  // Flow 2: 邀请好友助力
  const f2T = createUid('node');
  const f2Assist = createUid('node');
  const f2Chance = createUid('node');
  const f2Rank = createUid('node');

  // Flow 3: 加权抽奖
  const f3T = createUid('node');
  const f3Draw = createUid('node');
  const f3OpenWin = createUid('node');
  const f3Fail = createUid('node');

  // Flow 4: 打开玩法抽屉
  const f4T = createUid('node');
  const f4OpenDrawer = createUid('node');

  return {
    assets,
    canvases: [
      {
        id: homePageId,
        name: '邀友加权抽奖主会场',
        kind: 'page',
        isDefault: true,
        desktopLayout: 'centered',
        backgroundColor: '#FFFBEB',
        topologyPos: { x: 64, y: 80 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'heading',
            level: 1,
            text: '邀好友攒幸运值 · 加权抽现金红包',
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 12,
              backgroundColor: '#FEF3C7',
              textColor: '#92400E',
              fontSize: 18,
              textAlign: 'center',
            },
            layout: { x: 4, y: 16, w: 92, h: 60, zIndex: 1 },
          },
          {
            id: createUid('blk'),
            type: 'dynamic_metric',
            metricLabel: '累计幸运值（提升中奖率）',
            assetId: assetLuckyId,
            metricField: 'total_earned',
            style: {
              paddingY: 12,
              paddingX: 12,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              textColor: '#0F172A',
              fontSize: 14,
              textAlign: 'center',
            },
            layout: { x: 4, y: 88, w: 44, h: 90, zIndex: 2 },
          },
          {
            id: createUid('blk'),
            type: 'dynamic_metric',
            metricLabel: '剩余抽奖机会',
            assetId: assetChanceId,
            metricField: 'available_balance',
            style: {
              paddingY: 12,
              paddingX: 12,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              textColor: '#0F172A',
              fontSize: 14,
              textAlign: 'center',
            },
            layout: { x: 52, y: 88, w: 44, h: 90, zIndex: 3 },
          },
          {
            id: blkRegisterBtnId,
            type: 'action_button',
            buttonText: '立即报名领 1 次免费抽奖机会',
            buttonBgColor: '#EA580C',
            buttonTextColor: '#FFFFFF',
            interaction: {
              actionType: 'trigger_flow',
              triggerLabel: '点击「立即报名」',
            },
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 12,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 14,
              textAlign: 'center',
            },
            layout: { x: 6, y: 192, w: 88, h: 50, zIndex: 4 },
          },
          {
            id: blkAssistBtnId,
            type: 'action_button',
            buttonText: '邀好友助力 +30 幸运值 & +1 抽奖机会',
            buttonBgColor: '#2563EB',
            buttonTextColor: '#FFFFFF',
            interaction: {
              actionType: 'trigger_flow',
              triggerLabel: '点击「邀好友助力」',
            },
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 12,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 14,
              textAlign: 'center',
            },
            layout: { x: 6, y: 254, w: 88, h: 50, zIndex: 5 },
          },
          {
            id: blkLotteryBtnId,
            type: 'action_button',
            buttonText: '消耗 1 次机会 · 立即加权抽奖',
            buttonBgColor: '#DC2626',
            buttonTextColor: '#FFFFFF',
            interaction: {
              actionType: 'trigger_flow',
              triggerLabel: '点击「立即加权抽奖」',
            },
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 12,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 15,
              textAlign: 'center',
            },
            layout: { x: 6, y: 316, w: 88, h: 52, zIndex: 6 },
          },
          {
            id: createUid('blk'),
            type: 'repeater',
            repeaterSource: 'leaderboard',
            repeaterTitle: '幸运值实时榜单',
            repeaterItemBg: '#F8FAFC',
            repeaterShowRank: true,
            repeaterScoreLabel: '幸运值',
            repeaterPrimaryField: 'nickname',
            repeaterScoreAssetId: assetLuckyId,
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              textColor: '#0F172A',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 384, w: 92, h: 170, zIndex: 7 },
          },
          {
            id: blkRuleBtnId,
            type: 'action_button',
            buttonText: '查看加权概率说明',
            buttonBgColor: '#FDE68A',
            buttonTextColor: '#92400E',
            interaction: {
              actionType: 'open_overlay',
              targetCanvasId: ruleDrawerId,
              triggerLabel: '查看「玩法规则抽屉」',
            },
            style: {
              paddingY: 10,
              paddingX: 14,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#92400E',
              fontSize: 13,
              textAlign: 'center',
            },
            layout: { x: 20, y: 568, w: 60, h: 42, zIndex: 8 },
          },
        ],
      },
      {
        id: winModalId,
        name: '中奖喜报',
        kind: 'modal',
        desktopLayout: 'centered',
        backgroundColor: '#FFFFFF',
        topologyPos: { x: 420, y: 60 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'heading',
            level: 2,
            text: '🎉 抽中幸运大奖！',
            style: {
              paddingY: 10,
              paddingX: 12,
              borderRadius: 10,
              backgroundColor: '#FEF2F2',
              textColor: '#B91C1C',
              fontSize: 18,
              textAlign: 'center',
            },
            layout: { x: 6, y: 14, w: 88, h: 48, zIndex: 1 },
          },
          {
            id: createUid('blk'),
            type: 'rich_text',
            text: '奖品已自动发放至您的活动资产账户，邀请更多好友积累幸运值可进一步提升大奖概率。',
            richHtml:
              `<p style="text-align:center">本次抽奖已结算，奖励已自动入账！</p><p style="text-align:center;color:#64748B">当前累计幸运值：<span style="color:#EA580C;font-weight:600">{{asset:${assetLuckyId}:total_earned}}</span></p>`,
            style: {
              paddingY: 8,
              paddingX: 12,
              borderRadius: 8,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'center',
            },
            layout: { x: 6, y: 74, w: 88, h: 80, zIndex: 2 },
          },
        ],
      },
      {
        id: ruleDrawerId,
        name: '加权抽奖规则',
        kind: 'drawer',
        desktopLayout: 'centered',
        backgroundColor: '#FFFFFF',
        topologyPos: { x: 420, y: 270 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'rich_text',
            text: '幸运值加权说明：每邀请 1 位好友助力可获得 30 点幸运值与 1 次抽奖机会，幸运值越高，一等奖权重越高。',
            richHtml:
              '<p><strong>幸运值加权抽奖机制</strong></p><ul><li><strong>报名即领</strong>：完成首次报名立得 <span style="color:#EA580C;font-weight:600">1 次抽奖机会</span>。</li><li><strong>好友助力</strong>：每次成功邀请助力可获得 <span style="color:#2563EB;font-weight:600">+30 幸运值</span> 与 <strong>+1 次机会</strong>（上限 10 次）。</li><li><strong>加权算法</strong>：累计幸运值按 1.5 倍率叠加至大奖权重，上限加成 300 点。</li></ul>',
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 12, w: 92, h: 170, zIndex: 1 },
          },
        ],
      },
    ],
    flows: [
      {
        id: createUid('flow'),
        name: '报名领启动礼包',
        nodes: [
          {
            id: f1T,
            category: 'trigger',
            subType: 'page_click',
            title: '点击「立即报名」',
            x: 60,
            y: 120,
            config: { triggerElementId: blkRegisterBtnId, triggerCanvasId: homePageId },
          },
          {
            id: f1Reg,
            category: 'action',
            subType: 'register_activity',
            title: '报名登记 +10 幸运值',
            x: 330,
            y: 120,
            config: {
              preventDuplicateRegister: true,
              bonusAssetId: assetLuckyId,
              bonusAmount: 10,
            },
          },
          {
            id: f1Grant,
            category: 'action',
            subType: 'grant_asset',
            title: '赠送 1 次抽奖机会',
            x: 610,
            y: 60,
            config: {
              assetId: assetChanceId,
              amount: 1,
            },
          },
          {
            id: f1Ui,
            category: 'action',
            subType: 'update_ui_state',
            title: '按钮更新为「已报名」',
            x: 890,
            y: 60,
            config: {
              uiTargetCanvasId: homePageId,
              uiTargetElementId: blkRegisterBtnId,
              uiTextTemplate: '已报名 ✓（礼包已发放）',
              uiBgColor: '#64748B',
              uiDisabled: 'disable',
            },
          },
          {
            id: f1Fail,
            category: 'action',
            subType: 'show_toast',
            title: '已报名提示',
            x: 610,
            y: 220,
            config: {
              toastLevel: 'info',
              toastText: '您已完成活动报名，快去邀请好友助力吧',
            },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f1T, target: f1Reg, branch: 'default' },
          { id: createUid('edge'), source: f1Reg, target: f1Grant, branch: 'true' },
          { id: createUid('edge'), source: f1Grant, target: f1Ui, branch: 'true' },
          { id: createUid('edge'), source: f1Reg, target: f1Fail, branch: 'false' },
        ],
      },
      {
        id: createUid('flow'),
        name: '邀好友助力与冲榜',
        nodes: [
          {
            id: f2T,
            category: 'trigger',
            subType: 'page_click',
            title: '点击「邀好友助力」',
            x: 60,
            y: 120,
            config: { triggerElementId: blkAssistBtnId, triggerCanvasId: homePageId },
          },
          {
            id: f2Assist,
            category: 'action',
            subType: 'invite_assist',
            title: '好友助力 +30 幸运值',
            x: 330,
            y: 120,
            config: {
              assistMaxCount: 10,
              bonusAssetId: assetLuckyId,
              bonusAmount: 30,
            },
          },
          {
            id: f2Chance,
            category: 'action',
            subType: 'grant_asset',
            title: '奖励 +1 次抽奖机会',
            x: 610,
            y: 120,
            config: {
              assetId: assetChanceId,
              amount: 1,
            },
          },
          {
            id: f2Rank,
            category: 'action',
            subType: 'update_leaderboard',
            title: '同步更新幸运值榜单',
            x: 890,
            y: 120,
            config: {
              assetId: assetLuckyId,
              amount: 30,
              leaderboardName: '幸运值实时榜单',
            },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f2T, target: f2Assist, branch: 'default' },
          { id: createUid('edge'), source: f2Assist, target: f2Chance, branch: 'true' },
          { id: createUid('edge'), source: f2Chance, target: f2Rank, branch: 'true' },
        ],
      },
      {
        id: createUid('flow'),
        name: '幸运值加权抽奖流程',
        nodes: [
          {
            id: f3T,
            category: 'trigger',
            subType: 'page_click',
            title: '点击「立即加权抽奖」',
            x: 60,
            y: 120,
            config: { triggerElementId: blkLotteryBtnId, triggerCanvasId: homePageId },
          },
          {
            id: f3Draw,
            category: 'action',
            subType: 'lottery_draw',
            title: '幸运值加权抽奖',
            x: 340,
            y: 120,
            config: {
              lotteryMode: 'weighted_draw',
              costAssetId: assetChanceId,
              costAmount: 1,
              weightRules: [
                {
                  id: createUid('wr'),
                  assetId: assetLuckyId,
                  multiplier: 1.5,
                  maxContribution: 300,
                  metricField: 'total_earned',
                },
              ],
              prizes: [
                { id: createUid('pr'), name: '88元现金红包券', assetId: assetPrizeId, amount: 88, baseWeight: 10 },
                { id: createUid('pr'), name: '18元现金红包券', assetId: assetPrizeId, amount: 18, baseWeight: 35 },
                { id: createUid('pr'), name: '15点幸运值加成', assetId: assetLuckyId, amount: 15, baseWeight: 55 },
              ],
            },
          },
          {
            id: f3OpenWin,
            category: 'action',
            subType: 'open_overlay',
            title: '唤起「中奖喜报」弹窗',
            x: 650,
            y: 60,
            config: { targetCanvasId: winModalId },
          },
          {
            id: f3Fail,
            category: 'action',
            subType: 'show_toast',
            title: '机会不足提示',
            x: 650,
            y: 220,
            config: {
              toastLevel: 'error',
              toastText: '抽奖机会不足，点击上方报名或邀好友助力即可获取',
            },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f3T, target: f3Draw, branch: 'default' },
          { id: createUid('edge'), source: f3Draw, target: f3OpenWin, branch: 'true' },
          { id: createUid('edge'), source: f3Draw, target: f3Fail, branch: 'false' },
        ],
      },
      {
        id: createUid('flow'),
        name: '查看加权规则抽屉',
        nodes: [
          {
            id: f4T,
            category: 'trigger',
            subType: 'page_click',
            title: '查看「玩法规则抽屉」',
            x: 60,
            y: 120,
            config: { triggerElementId: blkRuleBtnId, triggerCanvasId: homePageId },
          },
          {
            id: f4OpenDrawer,
            category: 'action',
            subType: 'open_overlay',
            title: '唤起「加权抽奖规则」抽屉',
            x: 340,
            y: 120,
            config: { targetCanvasId: ruleDrawerId },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f4T, target: f4OpenDrawer, branch: 'default' },
        ],
      },
    ],
  };
}

function buildTeamPkDraft(now: string): ActivityDraft {
  const assetEnergyId = createUid('ast');
  const assetPoolId = createUid('ast');

  const homePageId = createUid('page');
  const ruleModalId = createUid('modal');

  const blkJoinRedId = createUid('blk');
  const blkJoinBlueId = createUid('blk');
  const blkBoostId = createUid('blk');
  const blkSplitId = createUid('blk');
  const blkRuleBtnId = createUid('blk');

  const assets: AssetDefinition[] = [
    {
      id: assetEnergyId,
      name: '阵营能量值',
      category: 'numeric',
      unit: '点',
      totalStock: null,
      issuedCount: 0,
      perUserLimit: null,
      createdAt: now,
    },
    {
      id: assetPoolId,
      name: '瓜分奖金券',
      category: 'external_reward',
      unit: '元',
      totalStock: 10000,
      issuedCount: 0,
      perUserLimit: null,
      externalCode: 'TEAM_PK_POOL',
      createdAt: now,
    },
  ];

  const f1T = createUid('node');
  const f1Join = createUid('node');
  const f1Rank = createUid('node');

  const f2T = createUid('node');
  const f2Join = createUid('node');
  const f2Rank = createUid('node');

  const f3T = createUid('node');
  const f3Grant = createUid('node');
  const f3Rank = createUid('node');
  const f3Fail = createUid('node');

  const f4T = createUid('node');
  const f4Split = createUid('node');

  const f5T = createUid('node');
  const f5Open = createUid('node');

  return {
    assets,
    canvases: [
      {
        id: homePageId,
        name: '红蓝阵营 PK 主会场',
        kind: 'page',
        isDefault: true,
        desktopLayout: 'centered',
        backgroundColor: '#F8FAFC',
        topologyPos: { x: 64, y: 80 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'heading',
            level: 1,
            text: '红蓝阵营巅峰 PK · 瓜分 10,000 元奖池',
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 12,
              backgroundColor: '#0F172A',
              textColor: '#FFFFFF',
              fontSize: 17,
              textAlign: 'center',
            },
            layout: { x: 4, y: 16, w: 92, h: 58, zIndex: 1 },
          },
          {
            id: createUid('blk'),
            type: 'columns',
            leftTitle: '烈焰红队',
            leftBody: '加入即赠 50 能量值，获胜全队瓜分万元奖金池。',
            rightTitle: '极光蓝队',
            rightBody: '加入即赠 50 能量值，冲榜额外赢取阵营荣誉。',
            style: {
              paddingY: 10,
              paddingX: 10,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              textColor: '#0F172A',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 86, w: 92, h: 112, zIndex: 2 },
          },
          {
            id: blkJoinRedId,
            type: 'action_button',
            buttonText: '加入烈焰红队',
            buttonBgColor: '#DC2626',
            buttonTextColor: '#FFFFFF',
            interaction: { actionType: 'trigger_flow', triggerLabel: '加入烈焰红队' },
            style: {
              paddingY: 10,
              paddingX: 12,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 14,
              textAlign: 'center',
            },
            layout: { x: 4, y: 210, w: 44, h: 46, zIndex: 3 },
          },
          {
            id: blkJoinBlueId,
            type: 'action_button',
            buttonText: '加入极光蓝队',
            buttonBgColor: '#2563EB',
            buttonTextColor: '#FFFFFF',
            interaction: { actionType: 'trigger_flow', triggerLabel: '加入极光蓝队' },
            style: {
              paddingY: 10,
              paddingX: 12,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 14,
              textAlign: 'center',
            },
            layout: { x: 52, y: 210, w: 44, h: 46, zIndex: 4 },
          },
          {
            id: createUid('blk'),
            type: 'progress_bar',
            progressTitle: '我的个人贡献能量（200 点解锁瓜分资格）',
            assetId: assetEnergyId,
            metricField: 'total_earned',
            progressTarget: 200,
            progressColor: '#7C3AED',
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              textColor: '#0F172A',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 268, w: 92, h: 80, zIndex: 5 },
          },
          {
            id: blkBoostId,
            type: 'action_button',
            buttonText: '为我的阵营充能 +25 能量值',
            buttonBgColor: '#7C3AED',
            buttonTextColor: '#FFFFFF',
            interaction: { actionType: 'trigger_flow', triggerLabel: '为阵营充能' },
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 12,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 14,
              textAlign: 'center',
            },
            layout: { x: 6, y: 360, w: 88, h: 48, zIndex: 6 },
          },
          {
            id: blkSplitId,
            type: 'action_button',
            buttonText: '模拟开奖：胜利阵营瓜分万元奖池',
            buttonBgColor: '#0F766E',
            buttonTextColor: '#FFFFFF',
            interaction: { actionType: 'trigger_flow', triggerLabel: '触发阵营奖池瓜分' },
            style: {
              paddingY: 10,
              paddingX: 14,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 13,
              textAlign: 'center',
            },
            layout: { x: 6, y: 420, w: 88, h: 46, zIndex: 7 },
          },
          {
            id: createUid('blk'),
            type: 'repeater',
            repeaterSource: 'leaderboard',
            repeaterTitle: '阵营能量贡献榜',
            repeaterItemBg: '#F8FAFC',
            repeaterShowRank: true,
            repeaterScoreLabel: '能量值',
            repeaterPrimaryField: 'nickname',
            repeaterScoreAssetId: assetEnergyId,
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              textColor: '#0F172A',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 478, w: 92, h: 165, zIndex: 8 },
          },
          {
            id: blkRuleBtnId,
            type: 'action_button',
            buttonText: 'PK 瓜分规则说明',
            buttonBgColor: '#E2E8F0',
            buttonTextColor: '#334155',
            interaction: {
              actionType: 'open_overlay',
              targetCanvasId: ruleModalId,
              triggerLabel: '查看「PK 瓜分规则」',
            },
            style: {
              paddingY: 9,
              paddingX: 14,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'center',
            },
            layout: { x: 22, y: 656, w: 56, h: 42, zIndex: 9 },
          },
        ],
      },
      {
        id: ruleModalId,
        name: 'PK 瓜分规则说明',
        kind: 'modal',
        desktopLayout: 'centered',
        backgroundColor: '#FFFFFF',
        topologyPos: { x: 420, y: 80 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'rich_text',
            text: '红蓝阵营 PK 规则：先选择阵营加入即可获得 50 初始能量，每日充能累加阵营总能量，结算时获胜阵营平分 10,000 元奖金券。',
            richHtml:
              '<p><strong>阵营 PK 奖池瓜分规则</strong></p><ol><li>选择 <span style="color:#DC2626;font-weight:600">烈焰红队</span> 或 <span style="color:#2563EB;font-weight:600">极光蓝队</span> 即可立即获得 50 能量值。</li><li>已入队成员点击「充能」可为所属阵营贡献 <strong>+25 能量值</strong>。</li><li>开奖结算时，获胜阵营成员共同瓜分 <span style="color:#0F766E;font-weight:600">10,000 元奖金券</span>。</li></ol>',
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 12, w: 92, h: 170, zIndex: 1 },
          },
        ],
      },
    ],
    flows: [
      {
        id: createUid('flow'),
        name: '加入烈焰红队流程',
        nodes: [
          {
            id: f1T,
            category: 'trigger',
            subType: 'page_click',
            title: '加入烈焰红队',
            x: 60,
            y: 120,
            config: { triggerElementId: blkJoinRedId, triggerCanvasId: homePageId },
          },
          {
            id: f1Join,
            category: 'action',
            subType: 'join_team',
            title: '加入「烈焰红队」+50 能量',
            x: 340,
            y: 120,
            config: {
              targetTeamName: '烈焰红队',
              allowSwitchTeam: false,
              bonusAssetId: assetEnergyId,
              bonusAmount: 50,
            },
          },
          {
            id: f1Rank,
            category: 'action',
            subType: 'update_leaderboard',
            title: '刷新阵营贡献榜',
            x: 650,
            y: 120,
            config: { assetId: assetEnergyId, amount: 50, leaderboardName: '阵营能量贡献榜' },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f1T, target: f1Join, branch: 'default' },
          { id: createUid('edge'), source: f1Join, target: f1Rank, branch: 'true' },
        ],
      },
      {
        id: createUid('flow'),
        name: '加入极光蓝队流程',
        nodes: [
          {
            id: f2T,
            category: 'trigger',
            subType: 'page_click',
            title: '加入极光蓝队',
            x: 60,
            y: 120,
            config: { triggerElementId: blkJoinBlueId, triggerCanvasId: homePageId },
          },
          {
            id: f2Join,
            category: 'action',
            subType: 'join_team',
            title: '加入「极光蓝队」+50 能量',
            x: 340,
            y: 120,
            config: {
              targetTeamName: '极光蓝队',
              allowSwitchTeam: false,
              bonusAssetId: assetEnergyId,
              bonusAmount: 50,
            },
          },
          {
            id: f2Rank,
            category: 'action',
            subType: 'update_leaderboard',
            title: '刷新阵营贡献榜',
            x: 650,
            y: 120,
            config: { assetId: assetEnergyId, amount: 50, leaderboardName: '阵营能量贡献榜' },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f2T, target: f2Join, branch: 'default' },
          { id: createUid('edge'), source: f2Join, target: f2Rank, branch: 'true' },
        ],
      },
      {
        id: createUid('flow'),
        name: '阵营充能流程',
        nodes: [
          {
            id: f3T,
            category: 'trigger',
            subType: 'page_click',
            title: '为阵营充能',
            x: 60,
            y: 120,
            config: { triggerElementId: blkBoostId, triggerCanvasId: homePageId },
          },
          {
            id: f3Grant,
            category: 'action',
            subType: 'grant_asset',
            title: '校验已入队并发放 +25 能量',
            x: 340,
            y: 120,
            config: {
              assetId: assetEnergyId,
              amount: 25,
              preconditionLogic: 'all',
              preconditions: [
                {
                  id: createUid('cond'),
                  fieldKey: 'user.team',
                  operator: 'neq',
                  value: '',
                },
              ],
            },
          },
          {
            id: f3Rank,
            category: 'action',
            subType: 'update_leaderboard',
            title: '更新阵营贡献榜',
            x: 660,
            y: 60,
            config: { assetId: assetEnergyId, amount: 25, leaderboardName: '阵营能量贡献榜' },
          },
          {
            id: f3Fail,
            category: 'action',
            subType: 'show_toast',
            title: '未入队提示',
            x: 660,
            y: 220,
            config: {
              toastLevel: 'error',
              toastText: '请先选择加入「烈焰红队」或「极光蓝队」后再充能',
            },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f3T, target: f3Grant, branch: 'default' },
          { id: createUid('edge'), source: f3Grant, target: f3Rank, branch: 'true' },
          { id: createUid('edge'), source: f3Grant, target: f3Fail, branch: 'false' },
        ],
      },
      {
        id: createUid('flow'),
        name: '胜利阵营奖池瓜分',
        nodes: [
          {
            id: f4T,
            category: 'trigger',
            subType: 'page_click',
            title: '触发阵营奖池瓜分',
            x: 60,
            y: 120,
            config: { triggerElementId: blkSplitId, triggerCanvasId: homePageId },
          },
          {
            id: f4Split,
            category: 'action',
            subType: 'lottery_draw',
            title: '阵营奖池均分结算',
            x: 350,
            y: 120,
            config: {
              lotteryMode: 'team_pool_split',
              poolTotalAmount: 10000,
              poolAssetId: assetPoolId,
              splitStrategy: 'equal',
              winningTeam: '烈焰红队',
            },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f4T, target: f4Split, branch: 'default' },
        ],
      },
      {
        id: createUid('flow'),
        name: '查看 PK 规则弹窗',
        nodes: [
          {
            id: f5T,
            category: 'trigger',
            subType: 'page_click',
            title: '查看「PK 瓜分规则」',
            x: 60,
            y: 120,
            config: { triggerElementId: blkRuleBtnId, triggerCanvasId: homePageId },
          },
          {
            id: f5Open,
            category: 'action',
            subType: 'open_overlay',
            title: '唤起「PK 瓜分规则说明」弹窗',
            x: 340,
            y: 120,
            config: { targetCanvasId: ruleModalId },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f5T, target: f5Open, branch: 'default' },
        ],
      },
    ],
  };
}

function buildPreorderLaunchDraft(now: string): ActivityDraft {
  const assetVoucherId = createUid('ast');
  const assetHeatId = createUid('ast');

  const homePageId = createUid('page');
  const ticketModalId = createUid('modal');
  const perkDrawerId = createUid('drawer');

  const blkReserveBtnId = createUid('blk');
  const blkPerksBtnId = createUid('blk');

  const assets: AssetDefinition[] = [
    {
      id: assetVoucherId,
      name: '早鸟立减券',
      category: 'external_reward',
      unit: '张',
      totalStock: 20000,
      issuedCount: 0,
      perUserLimit: 1,
      externalCode: 'EARLY_BIRD_100',
      createdAt: now,
    },
    {
      id: assetHeatId,
      name: '预约热度值',
      category: 'numeric',
      unit: '点',
      totalStock: null,
      issuedCount: 0,
      perUserLimit: null,
      createdAt: now,
    },
  ];

  const f1T = createUid('node');
  const f1Reg = createUid('node');
  const f1Grant = createUid('node');
  const f1Ui = createUid('node');
  const f1ModalOk = createUid('node');
  const f1ModalAlready = createUid('node');

  const f2T = createUid('node');
  const f2OpenDrawer = createUid('node');

  return {
    assets,
    canvases: [
      {
        id: homePageId,
        name: '新品首发预约页',
        kind: 'page',
        isDefault: true,
        desktopLayout: 'centered',
        backgroundColor: '#FFFFFF',
        topologyPos: { x: 64, y: 80 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'heading',
            level: 1,
            text: '2026 旗舰新品首发预约 · 解锁早鸟权益',
            style: {
              paddingY: 14,
              paddingX: 16,
              borderRadius: 12,
              backgroundColor: '#F1F5F9',
              textColor: '#0F172A',
              fontSize: 18,
              textAlign: 'center',
            },
            layout: { x: 4, y: 18, w: 92, h: 64, zIndex: 1 },
          },
          {
            id: createUid('blk'),
            type: 'rich_text',
            text: '新品首发预约专享：1. 一键预约立得 100 元早鸟立减券；2. 优先发货绿色通道；3. 晒单加赠 1 年延保服务。',
            richHtml:
              '<p><strong>新品首发 · 三重早鸟专享礼遇</strong></p><ul><li><span style="color:#2563EB;font-weight:600">立减礼</span>：完成预约即刻发放 <strong>100 元早鸟立减券</strong>。</li><li><span style="color:#059669;font-weight:600">极速发</span>：首发日享优先锁仓与顺丰极速发货通道。</li><li><span style="color:#D97706;font-weight:600">延保礼</span>：凭预约凭证下单额外获赠官方 1 年延保。</li></ul>',
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 12,
              backgroundColor: '#F8FAFC',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 96, w: 92, h: 148, zIndex: 2 },
          },
          {
            id: createUid('blk'),
            type: 'progress_bar',
            progressTitle: '我的预约热度值（满 100 解锁隐藏礼盒）',
            assetId: assetHeatId,
            metricField: 'total_earned',
            progressTarget: 100,
            progressColor: '#0F172A',
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 12,
              backgroundColor: '#F8FAFC',
              textColor: '#0F172A',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 258, w: 92, h: 80, zIndex: 3 },
          },
          {
            id: blkReserveBtnId,
            type: 'action_button',
            buttonText: '立即免费预约 · 领取 100 元早鸟券',
            buttonBgColor: '#0F172A',
            buttonTextColor: '#FFFFFF',
            interaction: {
              actionType: 'trigger_flow',
              triggerLabel: '点击「立即免费预约」',
            },
            style: {
              paddingY: 12,
              paddingX: 16,
              borderRadius: 12,
              backgroundColor: 'transparent',
              textColor: '#FFFFFF',
              fontSize: 15,
              textAlign: 'center',
            },
            layout: { x: 6, y: 356, w: 88, h: 54, zIndex: 4 },
          },
          {
            id: blkPerksBtnId,
            type: 'action_button',
            buttonText: '查看阶梯解锁福利详情',
            buttonBgColor: '#F1F5F9',
            buttonTextColor: '#334155',
            interaction: {
              actionType: 'open_overlay',
              targetCanvasId: perkDrawerId,
              triggerLabel: '查看「阶梯福利抽屉」',
            },
            style: {
              paddingY: 10,
              paddingX: 14,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'center',
            },
            layout: { x: 18, y: 424, w: 64, h: 44, zIndex: 5 },
          },
        ],
      },
      {
        id: ticketModalId,
        name: '预约成功凭证',
        kind: 'modal',
        desktopLayout: 'centered',
        backgroundColor: '#FFFFFF',
        topologyPos: { x: 420, y: 60 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'heading',
            level: 2,
            text: '✓ 预约成功 · 早鸟权益已锁定',
            style: {
              paddingY: 10,
              paddingX: 14,
              borderRadius: 10,
              backgroundColor: '#ECFDF5',
              textColor: '#047857',
              fontSize: 16,
              textAlign: 'center',
            },
            layout: { x: 6, y: 14, w: 88, h: 48, zIndex: 1 },
          },
          {
            id: createUid('blk'),
            type: 'rich_text',
            text: '您的 100 元早鸟立减券已发放至账户，首发开售时下单将自动抵扣。',
            richHtml:
              `<p style="text-align:center">已为您锁定新品首发资格，<strong>100 元早鸟立减券</strong>已到账。</p><p style="text-align:center;color:#64748B">当前已持有早鸟券：<span style="color:#059669;font-weight:600">{{asset:${assetVoucherId}:available_balance}} 张</span></p>`,
            style: {
              paddingY: 8,
              paddingX: 12,
              borderRadius: 8,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'center',
            },
            layout: { x: 6, y: 74, w: 88, h: 86, zIndex: 2 },
          },
        ],
      },
      {
        id: perkDrawerId,
        name: '阶梯福利说明',
        kind: 'drawer',
        desktopLayout: 'centered',
        backgroundColor: '#FFFFFF',
        topologyPos: { x: 420, y: 270 },
        blocks: [
          {
            id: createUid('blk'),
            type: 'rich_text',
            text: '阶梯预约解锁：预约人数满 1 万解锁配件折扣，满 5 万解锁免息分期，满 10 万抽免单锦鲤。',
            richHtml:
              '<p><strong>全网阶梯预约里程碑</strong></p><table><thead><tr><th>预约里程碑</th><th>全员解锁福利</th></tr></thead><tbody><tr><td>10,000 人</td><td>原装配件限时 7 折</td></tr><tr><td>50,000 人</td><td>12 期免息分期补贴</td></tr><tr><td>100,000 人</td><td>抽取 10 名首发全额免单</td></tr></tbody></table>',
            style: {
              paddingY: 12,
              paddingX: 14,
              borderRadius: 10,
              backgroundColor: 'transparent',
              textColor: '#334155',
              fontSize: 13,
              textAlign: 'left',
            },
            layout: { x: 4, y: 12, w: 92, h: 170, zIndex: 1 },
          },
        ],
      },
    ],
    flows: [
      {
        id: createUid('flow'),
        name: '一键预约发早鸟券流程',
        nodes: [
          {
            id: f1T,
            category: 'trigger',
            subType: 'page_click',
            title: '点击「立即免费预约」',
            x: 60,
            y: 120,
            config: { triggerElementId: blkReserveBtnId, triggerCanvasId: homePageId },
          },
          {
            id: f1Reg,
            category: 'action',
            subType: 'register_activity',
            title: '新品预约登记 +100 热度',
            x: 340,
            y: 120,
            config: {
              preventDuplicateRegister: true,
              bonusAssetId: assetHeatId,
              bonusAmount: 100,
            },
          },
          {
            id: f1Grant,
            category: 'action',
            subType: 'external_reward',
            title: '发放 100 元早鸟立减券',
            x: 630,
            y: 50,
            config: {
              rewardAssetId: assetVoucherId,
              rewardAmount: 1,
              rewardChannel: '卡券中心',
            },
          },
          {
            id: f1Ui,
            category: 'action',
            subType: 'update_ui_state',
            title: '按钮更新为「已预约」',
            x: 920,
            y: 50,
            config: {
              uiTargetCanvasId: homePageId,
              uiTargetElementId: blkReserveBtnId,
              uiTextTemplate: '已预约 ✓ 查看早鸟凭证',
              uiBgColor: '#059669',
            },
          },
          {
            id: f1ModalOk,
            category: 'action',
            subType: 'open_overlay',
            title: '唤起「预约成功凭证」弹窗',
            x: 1210,
            y: 50,
            config: { targetCanvasId: ticketModalId },
          },
          {
            id: f1ModalAlready,
            category: 'action',
            subType: 'open_overlay',
            title: '已预约直接展示凭证弹窗',
            x: 630,
            y: 220,
            config: { targetCanvasId: ticketModalId },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f1T, target: f1Reg, branch: 'default' },
          { id: createUid('edge'), source: f1Reg, target: f1Grant, branch: 'true' },
          { id: createUid('edge'), source: f1Grant, target: f1Ui, branch: 'true' },
          { id: createUid('edge'), source: f1Ui, target: f1ModalOk, branch: 'true' },
          { id: createUid('edge'), source: f1Reg, target: f1ModalAlready, branch: 'false' },
        ],
      },
      {
        id: createUid('flow'),
        name: '查看阶梯福利抽屉',
        nodes: [
          {
            id: f2T,
            category: 'trigger',
            subType: 'page_click',
            title: '查看「阶梯福利抽屉」',
            x: 60,
            y: 120,
            config: { triggerElementId: blkPerksBtnId, triggerCanvasId: homePageId },
          },
          {
            id: f2OpenDrawer,
            category: 'action',
            subType: 'open_overlay',
            title: '唤起「阶梯福利说明」抽屉',
            x: 340,
            y: 120,
            config: { targetCanvasId: perkDrawerId },
          },
        ],
        edges: [
          { id: createUid('edge'), source: f2T, target: f2OpenDrawer, branch: 'default' },
        ],
      },
    ],
  };
}

export const ACTIVITY_TEMPLATES: ActivityTemplateMeta[] = [
  {
    id: 'daily-checkin-rewards',
    name: '每日签到领积分与达标兑礼',
    category: '留存促活',
    description: '包含每日签到防重、积分进度条、达标扣减兑换满减券、按钮状态联动与居中弹窗提示。',
    accentColor: '#2563EB',
    highlights: ['3 个流程编排', '2 个关联弹窗', '条件校验与按钮变色'],
    buildDraft: buildDailyCheckinDraft,
  },
  {
    id: 'invite-weighted-lottery',
    name: '邀好友助力攒幸运值抽大奖',
    category: '裂变拉新',
    description: '包含报名领启动礼包、邀请好友助力冲榜、幸运值加权抽奖算法、实时榜单与中奖喜报弹窗。',
    accentColor: '#EA580C',
    highlights: ['加权抽奖引擎', '实时排行榜', '弹窗 + 规则抽屉'],
    buildDraft: buildInviteLotteryDraft,
  },
  {
    id: 'team-pk-pool-split',
    name: '红蓝阵营 PK 瓜分万元奖池',
    category: '社群对抗',
    description: '包含红蓝选队入阵、已入队前置条件校验、每日充能打榜、胜利阵营奖池均分结算。',
    accentColor: '#7C3AED',
    highlights: ['双阵营对抗', '前置条件拦截', '奖池瓜分结算'],
    buildDraft: buildTeamPkDraft,
  },
  {
    id: 'preorder-milestone-unlock',
    name: '新品首发预约与阶梯解锁福利',
    category: '新品首发',
    description: '包含富文本卖点与阶梯福利表格、防重复预约发早鸟券、已预约自动切换为凭证查看入口。',
    accentColor: '#0F766E',
    highlights: ['富文本表格排版', '防重预约发券', '成功/已预约双分支'],
    buildDraft: buildPreorderLaunchDraft,
  },
];

export function createActivityFromTemplate(
  templateId: string,
  existing: ActivityRecord[],
  customName?: string
): ActivityRecord | null {
  const tpl = ACTIVITY_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return null;
  const now = new Date().toISOString();
  const id = generateActivityId(existing);
  const draft = tpl.buildDraft(now);
  return {
    id,
    name: (customName && customName.trim()) || tpl.name,
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    draft,
    publishedSnapshot: null,
  };
}
