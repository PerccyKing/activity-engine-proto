import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  GitBranch,
  Layers,
  LayoutTemplate,
  Rocket,
} from 'lucide-react';
import {
  ActivityDraft,
  ActivityRecord,
  ActivityStatus,
  AssetDefinition,
  FlowNode,
  TraceRecord,
} from './types/engine';
import {
  createBlankActivity,
  createUid,
  duplicateActivity,
  loadActivities,
  loadTraces,
  saveActivities,
  saveTraces,
} from './utils/storage';
import { createActivityFromTemplate } from './utils/activityTemplates';
import { ActivityCenter } from './components/ActivityCenter';
import { PageDesigner } from './components/PageDesigner';
import { FlowOrchestrator } from './components/FlowOrchestrator';
import { PreviewDiagnostics } from './components/PreviewDiagnostics';
import { DiagnosticsConsole } from './components/DiagnosticsConsole';
import { AssetInventoryDrawer } from './components/AssetInventoryDrawer';
import { InlineAssetModal } from './components/InlineAssetModal';
import { ToastMessage, ToastStack } from './components/Toast';

type HomeTab = 'activities' | 'diagnostics';
type StudioTab = 'design' | 'flow' | 'preview';

export default function App() {
  const [activities, setActivities] = useState<ActivityRecord[]>(() => {
    const existing = loadActivities();
    if (existing.length > 0) return existing;
    try {
      if (localStorage.getItem('activity_engine_seeded_v1')) return [];
      const seeded: ActivityRecord[] = [];
      const t1 = createActivityFromTemplate('daily-checkin-rewards', seeded);
      if (t1) seeded.push(t1);
      const t2 = createActivityFromTemplate('invite-weighted-lottery', seeded);
      if (t2) seeded.push(t2);
      localStorage.setItem('activity_engine_seeded_v1', '1');
      return seeded;
    } catch {
      return [];
    }
  });
  const [traces, setTraces] = useState<TraceRecord[]>(() => loadTraces());
  const [homeTab, setHomeTab] = useState<HomeTab>('activities');

  // Active Activity Studio State
  const [activeActivityId, setActiveActivityId] = useState<string | null>(null);
  const [studioTab, setStudioTab] = useState<StudioTab>('design');
  const [activeCanvasId, setActiveCanvasId] = useState<string>('');
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [activeFlowId, setActiveFlowId] = useState<string>('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Drawers & Modals
  const [assetDrawerOpen, setAssetDrawerOpen] = useState(false);
  const [inlineAssetOpen, setInlineAssetOpen] = useState(false);
  const inlineAssetCallbackRef = useRef<((asset: AssetDefinition) => void) | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Persist to browser localStorage
  useEffect(() => {
    saveActivities(activities);
  }, [activities]);

  useEffect(() => {
    saveTraces(traces);
  }, [traces]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    setToasts((prev) => [...prev, { id: createUid('toast'), type, text }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const activeActivity = useMemo(
    () => activities.find((a) => a.id === activeActivityId) || null,
    [activities, activeActivityId]
  );

  const openActivity = (id: string, tab: StudioTab = 'design') => {
    const found = activities.find((a) => a.id === id);
    if (!found) return;
    setActiveActivityId(found.id);
    setStudioTab(tab);
    const defaultPage =
      found.draft.canvases.find((c) => c.kind === 'page' && c.isDefault) ||
      found.draft.canvases[0];
    setActiveCanvasId(defaultPage?.id || '');
    setSelectedBlockId(null);
    setSelectedOverlayId(null);
    setActiveFlowId(found.draft.flows[0]?.id || '');
    setSelectedNodeId(null);
  };

  const handleCreateActivity = (name: string) => {
    const created = createBlankActivity(name, activities);
    setActivities((prev) => [created, ...prev]);
    setActiveActivityId(created.id);
    setStudioTab('design');
    setActiveCanvasId(created.draft.canvases[0]?.id || '');
    setSelectedBlockId(null);
    setSelectedOverlayId(null);
    setActiveFlowId(created.draft.flows[0]?.id || '');
    setSelectedNodeId(null);
    notify('success', `已新建活动 ${created.id}，可直接开始页面设计`);
  };

  const handleCreateFromTemplate = (
    templateId: string,
    customName?: string,
    openTab: StudioTab = 'design'
  ) => {
    const created = createActivityFromTemplate(templateId, activities, customName);
    if (!created) return;
    setActivities((prev) => [created, ...prev]);
    setActiveActivityId(created.id);
    setStudioTab(openTab);
    const defaultPage =
      created.draft.canvases.find((c) => c.kind === 'page' && c.isDefault) ||
      created.draft.canvases[0];
    setActiveCanvasId(defaultPage?.id || '');
    setSelectedBlockId(null);
    setSelectedOverlayId(null);
    setActiveFlowId(created.draft.flows[0]?.id || '');
    setSelectedNodeId(null);
    notify(
      'success',
      `已基于模板创建 ${created.id}「${created.name}」，页面、弹窗、资产与流程已全部就绪`
    );
  };

  const handleDuplicateActivity = (id: string) => {
    const source = activities.find((a) => a.id === id);
    if (!source) return;
    const cloned = duplicateActivity(source, activities);
    setActivities((prev) => [cloned, ...prev]);
    notify('success', `已复制生成 ${cloned.id}（逻辑与资产定义已克隆，计数归零）`);
  };

  const handleDeleteActivity = (id: string) => {
    setActivities((prev) => prev.filter((a) => a.id !== id));
    if (activeActivityId === id) {
      setActiveActivityId(null);
    }
    notify('info', `已删除活动 ${id}`);
  };

  const handleChangeStatus = (id: string, status: ActivityStatus) => {
    setActivities((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, status, updatedAt: new Date().toISOString() } : a
      )
    );
    notify('info', `活动 ${id} 状态已更新`);
  };

  const updateActiveDraft = useCallback(
    (updater: (prev: ActivityDraft) => ActivityDraft) => {
      if (!activeActivityId) return;
      const now = new Date().toISOString();
      setActivities((prev) =>
        prev.map((act) =>
          act.id === activeActivityId
            ? { ...act, updatedAt: now, draft: updater(act.draft) }
            : act
        )
      );
    },
    [activeActivityId]
  );

  // US-2.4: Publish Snapshot Isolation (freeze draft into immutable publishedSnapshot)
  const handlePublishActivity = () => {
    if (!activeActivity) return;
    const now = new Date().toISOString();
    const nextVersion = (activeActivity.publishedSnapshot?.version || 0) + 1;
    const frozenCopy: ActivityDraft = JSON.parse(JSON.stringify(activeActivity.draft));

    setActivities((prev) =>
      prev.map((act) =>
        act.id === activeActivity.id
          ? {
              ...act,
              status: 'running',
              updatedAt: now,
              publishedSnapshot: {
                version: nextVersion,
                publishedAt: now,
                data: frozenCopy,
              },
            }
          : act
      )
    );
    notify('success', `已发布上线并锁定快照 v${nextVersion}，后续草稿编辑不影响线上版本`);
  };

  const handleOpenBoundFlow = (flowId: string, nodeId: string) => {
    setActiveFlowId(flowId);
    setSelectedNodeId(nodeId);
    setStudioTab('flow');
  };

  // Directly create a brand-new flow bound to a UI element without removing any existing flows
  const handleCreateNewFlowForElement = (elementId: string, canvasId: string, label: string) => {
    if (!activeActivity) return;
    const cleanLabel = (label || '页面点击').replace(/^点击「|」$/g, '').trim() || '页面点击';
    const newFlowId = createUid('flow');
    const newNode: FlowNode = {
      id: createUid('node'),
      category: 'trigger',
      subType: 'page_click',
      title: label || '页面按钮点击',
      x: 48,
      y: 72,
      config: {
        triggerElementId: elementId,
        triggerCanvasId: canvasId,
      },
    };

    updateActiveDraft((prev) => ({
      ...prev,
      flows: [
        ...prev.flows.map((f) => ({
          ...f,
          nodes: f.nodes.map((n) =>
            n.category === 'trigger' &&
            n.subType === 'page_click' &&
            n.config.triggerElementId === elementId
              ? { ...n, config: { ...n.config, triggerElementId: undefined, triggerCanvasId: undefined } }
              : n
          ),
        })),
        {
          id: newFlowId,
          name: `${cleanLabel}流程`,
          nodes: [newNode],
          edges: [],
        },
      ],
    }));

    setActiveFlowId(newFlowId);
    setSelectedNodeId(newNode.id);
    setStudioTab('flow');
    notify('success', `已新建流程「${cleanLabel}流程」并绑定触发入口，请继续编排下游组件`);
  };

  const handleRequestInlineAsset = (onCreated: (asset: AssetDefinition) => void) => {
    inlineAssetCallbackRef.current = onCreated;
    setInlineAssetOpen(true);
  };

  const handleAssetCreated = (asset: AssetDefinition) => {
    updateActiveDraft((prev) => ({
      ...prev,
      assets: [...prev.assets, asset],
    }));
    inlineAssetCallbackRef.current?.(asset);
    inlineAssetCallbackRef.current = null;
    notify('success', `资产「${asset.name}」已创建并自动回填选中`);
  };

  const handleRecordTrace = useCallback((trace: TraceRecord) => {
    setTraces((prev) => [trace, ...prev].slice(0, 200));
  }, []);

  // Home View (Activity Management Center or Global Diagnostics)
  if (!activeActivity) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
        {/* Top Bar 3-Zone Contract */}
        <header className="h-14 bg-white border-b border-[#E2E8F0] px-6 flex items-center justify-between gap-8 sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setHomeTab('activities')}
            className="text-base font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Activity Engine
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setHomeTab('activities')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                homeTab === 'activities'
                  ? 'text-[#0F172A] border-[#2563EB]'
                  : 'text-[#64748B] border-transparent hover:text-[#0F172A]'
              }`}
            >
              活动管理
            </button>
            <button
              type="button"
              onClick={() => setHomeTab('diagnostics')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                homeTab === 'diagnostics'
                  ? 'text-[#0F172A] border-[#2563EB]'
                  : 'text-[#64748B] border-transparent hover:text-[#0F172A]'
              }`}
            >
              全链路诊断台
            </button>
          </nav>

          <div className="text-xs text-[#64748B] whitespace-nowrap shrink-0 ae-tabular">
            {activities.length} 个活动 · 本地已同步
          </div>
        </header>

        <div className="flex-1">
          {homeTab === 'activities' ? (
            <ActivityCenter
              activities={activities}
              onCreateActivity={handleCreateActivity}
              onCreateFromTemplate={handleCreateFromTemplate}
              onEditActivity={(id) => openActivity(id, 'design')}
              onDuplicateActivity={handleDuplicateActivity}
              onPreviewActivity={(id) => openActivity(id, 'preview')}
              onDeleteActivity={handleDeleteActivity}
              onChangeStatus={handleChangeStatus}
            />
          ) : (
            <DiagnosticsConsole
              traces={traces}
              onClearTraces={() => {
                setTraces([]);
                notify('info', '诊断轨迹记录已清空');
              }}
            />
          )}
        </div>

        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // Active Activity Studio Workspace
  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#F8FAFC]">
      {/* Studio Top Bar: Breadcrumb Left — 3-Step Nav Center — Asset Drawer & Publish Right */}
      <header className="h-14 shrink-0 bg-white border-b border-[#E2E8F0] px-4 flex items-center justify-between gap-6 z-30">
        {/* Zone 1: Back & Activity Identity */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveActivityId(null)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            返回列表
          </button>
          <div className="h-4 w-px bg-[#E2E8F0] shrink-0" />
          <span className="font-mono text-xs font-medium text-[#64748B] ae-tabular whitespace-nowrap shrink-0">
            {activeActivity.id}
          </span>
          <input
            type="text"
            value={activeActivity.name}
            onChange={(e) => {
              const nextName = e.target.value;
              setActivities((prev) =>
                prev.map((a) =>
                  a.id === activeActivity.id
                    ? { ...a, name: nextName, updatedAt: new Date().toISOString() }
                    : a
                )
              );
            }}
            className="text-sm font-semibold text-[#0F172A] bg-transparent border border-transparent hover:border-[#E2E8F0] focus:border-[#2563EB] focus:bg-white rounded px-2 py-1 focus:outline-none truncate max-w-[220px]"
          />
        </div>

        {/* Zone 2: 3-Step Workflow Navigation (先页面设计 -> 再流程编排 -> 最后双端预览) */}
        <nav className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg shrink-0">
          {(
            [
              { id: 'design', label: '1. 页面设计', icon: <LayoutTemplate className="w-3.5 h-3.5" /> },
              { id: 'flow', label: '2. 流程编排', icon: <GitBranch className="w-3.5 h-3.5" /> },
              { id: 'preview', label: '3. 双端预览', icon: <Eye className="w-3.5 h-3.5" /> },
            ] as const
          ).map((step) => {
            const active = studioTab === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setStudioTab(step.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <span className={active ? 'text-[#2563EB]' : ''}>{step.icon}</span>
                {step.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Lightweight Global Asset Inventory Drawer + Primary Publish CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          {activeActivity.publishedSnapshot && (
            <span className="hidden xl:inline-flex items-center gap-1 text-xs text-[#16A34A] whitespace-nowrap">
              <CheckCircle2 className="w-3.5 h-3.5" />
              线上快照 v{activeActivity.publishedSnapshot.version}
            </span>
          )}

          <button
            type="button"
            onClick={() => setAssetDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#334155] hover:text-[#0F172A] bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-lg whitespace-nowrap shrink-0 cursor-pointer ae-tabular"
          >
            <Layers className="w-3.5 h-3.5 text-[#2563EB]" />
            资产清单（{activeActivity.draft.assets.length}）
          </button>

          <button
            type="button"
            onClick={handlePublishActivity}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5" />
            发布上线
          </button>
        </div>
      </header>

      {/* Studio Body */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {studioTab === 'design' && (
          <PageDesigner
            draft={activeActivity.draft}
            activeCanvasId={activeCanvasId}
            selectedBlockId={selectedBlockId}
            selectedOverlayId={selectedOverlayId}
            onSelectCanvas={setActiveCanvasId}
            onSelectBlock={(bid, ovId) => {
              setSelectedBlockId(bid);
              setSelectedOverlayId(ovId ?? null);
            }}
            onUpdateDraft={updateActiveDraft}
            onOpenBoundFlow={handleOpenBoundFlow}
            onCreateNewFlowForElement={handleCreateNewFlowForElement}
            onRequestInlineAsset={handleRequestInlineAsset}
            onNotify={notify}
          />
        )}

        {studioTab === 'flow' && (
          <FlowOrchestrator
            activityId={activeActivity.id}
            draft={activeActivity.draft}
            activeFlowId={activeFlowId}
            selectedNodeId={selectedNodeId}
            onSelectFlow={setActiveFlowId}
            onSelectNode={setSelectedNodeId}
            onUpdateDraft={updateActiveDraft}
            onRequestInlineAsset={handleRequestInlineAsset}
          />
        )}

        {studioTab === 'preview' && (
          <PreviewDiagnostics
            activity={activeActivity}
            allTraces={traces}
            onRecordTrace={handleRecordTrace}
            onMoveFlowNode={(flowId, nodeId, x, y) =>
              updateActiveDraft((prev) => ({
                ...prev,
                flows: prev.flows.map((f) =>
                  f.id === flowId
                    ? {
                        ...f,
                        nodes: f.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
                      }
                    : f
                ),
              }))
            }
            onNotify={notify}
          />
        )}
      </div>

      {/* Global Slide-over Asset Inventory Drawer */}
      <AssetInventoryDrawer
        open={assetDrawerOpen}
        onClose={() => setAssetDrawerOpen(false)}
        draft={activeActivity.draft}
        onUpdateAsset={(updated) =>
          updateActiveDraft((prev) => ({
            ...prev,
            assets: prev.assets.map((a) => (a.id === updated.id ? updated : a)),
          }))
        }
        onDeleteAsset={(assetId) => {
          updateActiveDraft((prev) => ({
            ...prev,
            assets: prev.assets.filter((a) => a.id !== assetId),
          }));
          notify('info', '资产已移除');
        }}
        onOpenCreateAsset={() => handleRequestInlineAsset(() => {})}
        onJumpToReference={(kind, locationId, targetId) => {
          if (kind === 'page_element') {
            setActiveCanvasId(locationId);
            setSelectedBlockId(targetId);
            setSelectedOverlayId(null);
            setStudioTab('design');
          } else {
            setActiveFlowId(locationId);
            setSelectedNodeId(targetId);
            setStudioTab('flow');
          }
        }}
      />

      {/* In-place Asset Creation Modal */}
      <InlineAssetModal
        open={inlineAssetOpen}
        onClose={() => {
          setInlineAssetOpen(false);
          inlineAssetCallbackRef.current = null;
        }}
        onCreated={handleAssetCreated}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
