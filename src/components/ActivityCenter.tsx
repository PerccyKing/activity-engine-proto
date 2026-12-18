import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircleDashed,
  Copy,
  Edit3,
  Eye,
  LayoutTemplate,
  Play,
  Plus,
  Search,
  StopCircle,
  Trash2,
  X,
} from 'lucide-react';
import { ActivityRecord, ActivityStatus } from '../types/engine';
import { formatDateTime, generateActivityId } from '../utils/storage';
import { ACTIVITY_TEMPLATES } from '../utils/activityTemplates';

interface ActivityCenterProps {
  activities: ActivityRecord[];
  onCreateActivity: (name: string) => void;
  onCreateFromTemplate: (templateId: string, customName?: string, openTab?: 'design' | 'preview') => void;
  onEditActivity: (id: string) => void;
  onDuplicateActivity: (id: string) => void;
  onPreviewActivity: (id: string) => void;
  onDeleteActivity: (id: string) => void;
  onChangeStatus: (id: string, status: ActivityStatus) => void;
}

const STATUS_META: Record<
  ActivityStatus,
  { label: string; colorClass: string; icon: React.ReactNode }
> = {
  draft: {
    label: '草稿',
    colorClass: 'text-[#D97706]',
    icon: <CircleDashed className="w-3.5 h-3.5 shrink-0" />,
  },
  running: {
    label: '运行中',
    colorClass: 'text-[#16A34A]',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  ended: {
    label: '已结束',
    colorClass: 'text-[#64748B]',
    icon: <StopCircle className="w-3.5 h-3.5 shrink-0" />,
  },
};

export const ActivityCenter: React.FC<ActivityCenterProps> = ({
  activities,
  onCreateActivity,
  onCreateFromTemplate,
  onEditActivity,
  onDuplicateActivity,
  onPreviewActivity,
  onDeleteActivity,
  onChangeStatus,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ActivityStatus>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('blank');
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const nextAutoId = useMemo(() => generateActivityId(activities), [activities]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activities
      .filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter))
      .filter((a) => {
        if (!q) return true;
        return a.id.toLowerCase().includes(q) || a.name.toLowerCase().includes(q);
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [activities, query, statusFilter]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setNameError('请输入活动名称');
      return;
    }
    if (selectedTemplateId === 'blank') {
      onCreateActivity(trimmed);
    } else {
      onCreateFromTemplate(selectedTemplateId, trimmed, 'design');
    }
    setNewName('');
    setSelectedTemplateId('blank');
    setNameError('');
    setCreateOpen(false);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8">
      {/* Section Header & Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">活动管理中心</h1>
          <p className="text-sm text-[#64748B] mt-1">
            管理全部活动生命周期，通过整活动复制复用已验证逻辑并独立重搭自定义界面。
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewName('');
            setSelectedTemplateId('blank');
            setNameError('');
            setCreateOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          新建活动
        </button>
      </div>

      {/* Built-in Ready-to-Use Activity Templates */}
      <section className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="w-4 h-4 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">精选活动模板（一键套用）</h2>
            <span className="text-xs text-[#64748B]">
              内置完整页面、居中弹窗、富文本规则、资产账本与可视化流程
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {ACTIVITY_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-xl p-4 flex flex-col justify-between transition-colors shadow-2xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    style={{ color: tpl.accentColor }}
                    className="text-[11px] font-semibold tracking-wide"
                  >
                    {tpl.category}
                  </span>
                  <span
                    style={{ backgroundColor: tpl.accentColor }}
                    className="w-2 h-2 rounded-full shrink-0"
                  />
                </div>
                <h3 className="text-sm font-semibold text-[#0F172A] leading-snug">
                  {tpl.name}
                </h3>
                <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                  {tpl.description}
                </p>
                <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] text-[#475569]">
                  {tpl.highlights.map((hl) => (
                    <span key={hl} className="inline-flex items-center gap-1">
                      <span className="w-1 h-1 rounded-full bg-[#94A3B8]" />
                      {hl}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onCreateFromTemplate(tpl.id, undefined, 'design')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  使用模板
                </button>
                <button
                  type="button"
                  onClick={() => onCreateFromTemplate(tpl.id, undefined, 'preview')}
                  title="立即创建并进入双端互动沙箱试玩"
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  试玩
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="按活动标识（ACT-...）或活动名称搜索"
            className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg self-start sm:self-auto">
          {(
            [
              { value: 'all', label: '全部' },
              { value: 'draft', label: '草稿' },
              { value: 'running', label: '运行中' },
              { value: 'ended', label: '已结束' },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Standard 5-Column Data Table (No config summary column) */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="py-3 px-4 w-[180px] whitespace-nowrap">活动标识</th>
                <th className="py-3 px-4">活动名称</th>
                <th className="py-3 px-4 w-[140px] whitespace-nowrap">活动状态</th>
                <th className="py-3 px-4 w-[180px] whitespace-nowrap">最后更新时间</th>
                <th className="py-3 px-4 w-[240px] text-right whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-16 px-6 text-center">
                    {activities.length === 0 ? (
                      <div className="max-w-md mx-auto">
                        <p className="text-base font-medium text-[#0F172A]">暂无活动记录</p>
                        <p className="text-sm text-[#64748B] mt-1.5">
                          点击新建空白活动，系统将按统一规则自动分配只读标识{' '}
                          <span className="font-mono text-[#0F172A]">{nextAutoId}</span>
                          ，随后即可自由搭建页面、编排流程并双端联动预览。
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setNewName('');
                            setNameError('');
                            setCreateOpen(true);
                          }}
                          className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          新建首个活动
                        </button>
                      </div>
                    ) : (
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">没有匹配的活动</p>
                        <p className="text-xs text-[#64748B] mt-1">
                          尝试更换关键词或切换状态筛选条件。
                        </p>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((act) => {
                  const statusInfo = STATUS_META[act.status];
                  return (
                    <tr
                      key={act.id}
                      className="hover:bg-[#F8FAFC] transition-colors group"
                    >
                      <td className="py-3.5 px-4 font-mono text-xs font-medium text-[#0F172A] ae-tabular whitespace-nowrap">
                        {act.id}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onEditActivity(act.id)}
                          className="text-left font-medium text-[#0F172A] hover:text-[#2563EB] transition-colors cursor-pointer"
                        >
                          {act.name}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusInfo.colorClass}`}>
                            {statusInfo.icon}
                            {statusInfo.label}
                          </span>
                          {act.status === 'running' && (
                            <button
                              type="button"
                              onClick={() => onChangeStatus(act.id, 'ended')}
                              className="ml-2 text-xs text-[#64748B] hover:text-[#DC2626] underline-offset-2 hover:underline opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            >
                              结束
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#64748B] ae-tabular whitespace-nowrap">
                        {formatDateTime(act.updatedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-3 text-xs font-medium">
                          <button
                            type="button"
                            onClick={() => onEditActivity(act.id)}
                            className="inline-flex items-center gap-1 text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            编辑
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateActivity(act.id)}
                            className="inline-flex items-center gap-1 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            复制
                          </button>
                          <button
                            type="button"
                            onClick={() => onPreviewActivity(act.id)}
                            className="inline-flex items-center gap-1 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            预览
                          </button>
                          {confirmDeleteId === act.id ? (
                            <span className="inline-flex items-center gap-1.5 pl-1 border-l border-[#E2E8F0]">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteActivity(act.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="text-[#DC2626] hover:underline cursor-pointer"
                              >
                                确认删除
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                              >
                                取消
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(act.id)}
                              aria-label="删除活动"
                              className="text-[#94A3B8] hover:text-[#DC2626] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Blank Activity Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-xl shadow-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#0F172A]">新建活动</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1.5">
                  选择起始模板
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTemplateId('blank')}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      selectedTemplateId === 'blank'
                        ? 'border-[#2563EB] bg-[#EFF6FF]/60'
                        : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[#0F172A]">空白活动</div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">
                      从空白画布与空白流程自由搭建
                    </div>
                  </button>
                  {ACTIVITY_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setSelectedTemplateId(tpl.id);
                        if (!newName.trim()) setNewName(tpl.name);
                      }}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        selectedTemplateId === tpl.id
                          ? 'border-[#2563EB] bg-[#EFF6FF]/60'
                          : 'border-[#E2E8F0] hover:border-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-[#0F172A] truncate">
                          {tpl.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#64748B] mt-0.5 truncate">
                        {tpl.category} · {tpl.highlights[0]}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1.5">
                  活动标识（系统自动分配，不可修改）
                </label>
                <input
                  type="text"
                  readOnly
                  value={nextAutoId}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#475569] cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1.5">
                  活动名称
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (nameError) setNameError('');
                  }}
                  placeholder="例如：2026 年终邀好友攒幸运值抽奖"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
                {nameError && <p className="text-xs text-[#DC2626] mt-1">{nameError}</p>}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
                >
                  创建并进入设计
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
