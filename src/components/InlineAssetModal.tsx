import React, { useState } from 'react';
import { X } from 'lucide-react';
import { AssetCategory, AssetDefinition } from '../types/engine';
import { createUid } from '../utils/storage';

interface InlineAssetModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (asset: AssetDefinition) => void;
}

export const InlineAssetModal: React.FC<InlineAssetModalProps> = ({
  open,
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory>('numeric');
  const [unit, setUnit] = useState('点');
  const [totalStock, setTotalStock] = useState('');
  const [perUserLimit, setPerUserLimit] = useState('');
  const [externalCode, setExternalCode] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleCategoryChange = (next: AssetCategory) => {
    setCategory(next);
    if (next === 'numeric') setUnit('点');
    else if (next === 'quota') setUnit('次');
    else setUnit('份');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('请输入资产名称');
      return;
    }
    if (category === 'external_reward' && !externalCode.trim()) {
      setError('外部权益与实物类资产需填写外部权益编码');
      return;
    }

    const parsedTotal = totalStock.trim() === '' ? null : Math.max(0, Number(totalStock));
    const parsedPerUser = perUserLimit.trim() === '' ? null : Math.max(0, Number(perUserLimit));

    const asset: AssetDefinition = {
      id: createUid('asset'),
      name: trimmed,
      category,
      unit: unit.trim() || '个',
      totalStock: parsedTotal !== null && !Number.isNaN(parsedTotal) ? parsedTotal : null,
      issuedCount: 0,
      perUserLimit: parsedPerUser !== null && !Number.isNaN(parsedPerUser) ? parsedPerUser : null,
      externalCode: category === 'external_reward' ? externalCode.trim() : undefined,
      createdAt: new Date().toISOString(),
    };

    onCreated(asset);
    setName('');
    setCategory('numeric');
    setUnit('点');
    setTotalStock('');
    setPerUserLimit('');
    setExternalCode('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-lg p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-[#0F172A]">就地新建资产</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1.5">资产名称</label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="例如：幸运值 / 抽奖券 / 50元现金券"
              className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1.5">资产类型</label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1F5F9] rounded-lg">
              {(
                [
                  { id: 'numeric', label: '数值类' },
                  { id: 'quota', label: '次数资格类' },
                  { id: 'external_reward', label: '外部权益/实物' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleCategoryChange(opt.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    category === opt.id
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1.5">单位</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1.5">发放总库存</label>
              <input
                type="number"
                min={0}
                value={totalStock}
                onChange={(e) => setTotalStock(e.target.value)}
                placeholder="不限"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1.5">单人上限</label>
              <input
                type="number"
                min={0}
                value={perUserLimit}
                onChange={(e) => setPerUserLimit(e.target.value)}
                placeholder="不限"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          {category === 'external_reward' && (
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1.5">
                外部权益编码（SPI RewardDistributor 对接凭证）
              </label>
              <input
                type="text"
                value={externalCode}
                onChange={(e) => {
                  setExternalCode(e.target.value);
                  setError('');
                }}
                placeholder="例如：COUPON_2026_50YUAN"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          )}

          <p className="text-xs text-[#64748B] leading-relaxed">
            资产由统一账本记账，不包含任何概率或权重配置；中奖权重与消耗口径请在「抽奖组件」中按需独立配置。创建后将立即自动回填至当前组件。
          </p>

          {error && <p className="text-xs text-[#DC2626]">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475569] bg-white border border-[#E2E8F0] rounded-lg hover:text-[#0F172A] cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
            >
              创建并选中
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
