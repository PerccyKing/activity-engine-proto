import React, { useMemo } from 'react';
import { ArrowUpRight, Layers, Plus, Trash2, X } from 'lucide-react';
import { ActivityDraft, AssetCategory, AssetDefinition } from '../types/engine';
import { collectAssetReferences } from '../utils/storage';

interface AssetInventoryDrawerProps {
  open: boolean;
  onClose: () => void;
  draft: ActivityDraft;
  onUpdateAsset: (asset: AssetDefinition) => void;
  onDeleteAsset: (assetId: string) => void;
  onOpenCreateAsset: () => void;
  onJumpToReference: (kind: 'page_element' | 'flow_component', locationId: string, targetId: string) => void;
}

const CATEGORY_LABELS: Record<AssetCategory, string> = {
  numeric: '数值类',
  quota: '次数资格类',
  external_reward: '外部权益与实物类',
};

export const AssetInventoryDrawer: React.FC<AssetInventoryDrawerProps> = ({
  open,
  onClose,
  draft,
  onUpdateAsset,
  onDeleteAsset,
  onOpenCreateAsset,
  onJumpToReference,
}) => {
  const refMap = useMemo(() => collectAssetReferences(draft), [draft]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/30" onClick={onClose}>
      <aside
        className="w-full max-w-lg bg-white h-full border-l border-[#E2E8F0] shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">活动资产清单</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              汇总各流程与页面就地创建的全部资产、库存上限与引用追踪
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenCreateAsset}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              新建资产
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
          {draft.assets.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <Layers className="w-8 h-8 text-[#94A3B8] mx-auto mb-3" />
              <p className="text-sm font-medium text-[#0F172A]">当前活动尚未创建任何资产</p>
              <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                无需前置配置。你可以在「流程编排」配置发放、扣减、条件或抽奖组件时，直接在下拉框底部点击「+ 新建资产」就地创建。
              </p>
            </div>
          ) : (
            draft.assets.map((asset) => {
              const refs = refMap[asset.id] || [];
              const remaining =
                asset.totalStock !== null ? Math.max(0, asset.totalStock - asset.issuedCount) : null;
              return (
                <div key={asset.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                        <span>{asset.name}</span>
                        <span className="text-xs font-normal text-[#64748B]">
                          · {CATEGORY_LABELS[asset.category]} · 单位「{asset.unit}」
                        </span>
                      </div>
                      {asset.externalCode && (
                        <p className="text-xs font-mono text-[#475569] mt-0.5">
                          外部权益编码：{asset.externalCode}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteAsset(asset.id)}
                      title="删除资产"
                      className="text-[#94A3B8] hover:text-[#DC2626] p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Editable Stock & Per-User Limit */}
                  <div className="grid grid-cols-3 gap-3 bg-[#F8FAFC] p-3 rounded-lg border border-[#E2E8F0]">
                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1">总库存设置</label>
                      <input
                        type="number"
                        min={0}
                        value={asset.totalStock === null ? '' : asset.totalStock}
                        placeholder="不限"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          onUpdateAsset({
                            ...asset,
                            totalStock: raw === '' ? null : Math.max(0, Number(raw)),
                          });
                        }}
                        className="w-full px-2 py-1 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#64748B] mb-1">单人获取上限</label>
                      <input
                        type="number"
                        min={0}
                        value={asset.perUserLimit === null ? '' : asset.perUserLimit}
                        placeholder="不限"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          onUpdateAsset({
                            ...asset,
                            perUserLimit: raw === '' ? null : Math.max(0, Number(raw)),
                          });
                        }}
                        className="w-full px-2 py-1 text-xs font-mono ae-tabular bg-white border border-[#E2E8F0] rounded text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B] mb-1">已发 / 剩余</div>
                      <div className="py-1 text-xs font-mono ae-tabular text-[#0F172A]">
                        {asset.issuedCount} / {remaining === null ? '∞' : remaining}
                      </div>
                    </div>
                  </div>

                  {/* Reverse References */}
                  <div>
                    <div className="text-xs font-medium text-[#475569] mb-1.5">
                      被引用位置（{refs.length}）
                    </div>
                    {refs.length === 0 ? (
                      <p className="text-xs text-[#94A3B8]">暂未被页面元素或流程组件引用</p>
                    ) : (
                      <div className="space-y-1">
                        {refs.map((ref, idx) => (
                          <button
                            key={`${ref.targetId}-${idx}`}
                            type="button"
                            onClick={() => {
                              onJumpToReference(ref.kind, ref.locationId, ref.targetId);
                              onClose();
                            }}
                            className="w-full flex items-center justify-between text-left px-2.5 py-1.5 text-xs bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-md transition-colors cursor-pointer"
                          >
                            <span className="truncate text-[#0F172A]">
                              <span className="font-medium">{ref.label}</span>
                              <span className="text-[#64748B]"> · {ref.detail}</span>
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0 ml-2" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
