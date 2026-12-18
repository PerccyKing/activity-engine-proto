import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { TraceRecord } from '../types/engine';
import { formatDateTime } from '../utils/storage';

interface DiagnosticsConsoleProps {
  traces: TraceRecord[];
  defaultActivityId?: string;
  onClearTraces?: () => void;
  onClose?: () => void;
  embedded?: boolean;
}

export const DiagnosticsConsole: React.FC<DiagnosticsConsoleProps> = ({
  traces,
  defaultActivityId = '',
  onClearTraces,
  onClose,
  embedded = false,
}) => {
  const [activityFilter, setActivityFilter] = useState(defaultActivityId);
  const [userFilter, setUserFilter] = useState('');
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const af = activityFilter.trim().toLowerCase();
    const uf = userFilter.trim().toLowerCase();
    return traces.filter((t) => {
      if (af && !t.activityId.toLowerCase().includes(af)) return false;
      if (
        uf &&
        !t.userId.toLowerCase().includes(uf) &&
        !t.userNickname.toLowerCase().includes(uf)
      ) {
        return false;
      }
      return true;
    });
  }, [traces, activityFilter, userFilter]);

  const activeTrace = useMemo(
    () => filtered.find((t) => t.id === selectedTraceId) || filtered[0] || null,
    [filtered, selectedTraceId]
  );

  return (
    <div className={embedded ? 'h-full flex flex-col bg-white' : 'max-w-[1280px] mx-auto px-6 py-8'}>
      {/* Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 ${
          embedded ? 'px-5 py-3.5 border-b border-[#E2E8F0]' : 'mb-6'
        }`}
      >
        <div>
          <h1 className={embedded ? 'text-base font-semibold text-[#0F172A]' : 'text-2xl font-semibold tracking-tight text-[#0F172A]'}>
            全链路事件轨迹诊断台
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            按 activityId 与 userId 检索事件上报、表达式命中详情、资产不可变流水账本及未达标拦截原因
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onClearTraces && traces.length > 0 && (
            <button
              type="button"
              onClick={onClearTraces}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#DC2626] bg-white border border-[#E2E8F0] rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              清空记录
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div
        className={`flex flex-wrap items-center gap-3 ${
          embedded ? 'px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0]' : 'mb-4'
        }`}
      >
        <div className="relative w-60">
          <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={activityFilter}
            onChange={(e) => setActivityFilter(e.target.value)}
            placeholder="筛选 activityId（ACT-...）"
            className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <div className="relative w-60">
          <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            placeholder="筛选 userId 或测试用户昵称"
            className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <span className="text-xs text-[#64748B] ae-tabular">
          匹配 {filtered.length} 条执行轨迹
        </span>
      </div>

      {/* Two-Column Trace List + Detail Audit */}
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 border border-[#E2E8F0] bg-white overflow-hidden ${
          embedded ? 'flex-1 min-h-0 border-x-0 border-b-0' : 'rounded-xl min-h-[540px]'
        }`}
      >
        {/* Left List */}
        <div className="lg:col-span-5 border-r border-[#E2E8F0] overflow-y-auto divide-y divide-[#F1F5F9]">
          {filtered.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <p className="text-sm font-medium text-[#0F172A]">暂无诊断轨迹</p>
              <p className="text-xs text-[#64748B] mt-1">
                在任意活动的「双端预览」中点击互动按钮、发送外部事件或执行定时开奖，全链路轨迹将自动归档至此。
              </p>
            </div>
          ) : (
            filtered.map((t) => {
              const selected = activeTrace?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTraceId(t.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    selected ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-medium text-[#0F172A] ae-tabular">
                      {t.activityId}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        t.finalStatus === 'success'
                          ? 'text-[#16A34A]'
                          : t.finalStatus === 'deduplicated'
                          ? 'text-[#D97706]'
                          : 'text-[#DC2626]'
                      }`}
                    >
                      {t.finalStatus === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : t.finalStatus === 'deduplicated' ? (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      {t.finalStatus === 'success'
                        ? '执行成功'
                        : t.finalStatus === 'deduplicated'
                        ? '幂等拦截'
                        : '条件拦截'}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-[#334155] mt-1 truncate">
                    {t.triggerSummary}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#64748B] mt-1">
                    <span className="font-mono">
                      {t.userId} · {t.userNickname}
                    </span>
                    <span className="font-mono ae-tabular">{formatDateTime(t.timestamp)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Full Audit Detail */}
        <div className="lg:col-span-7 overflow-y-auto p-5 space-y-5 bg-[#F8FAFC]/50">
          {activeTrace ? (
            <>
              {/* Trace Summary Header */}
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-[#0F172A]">
                    流程「{activeTrace.flowName}」· {activeTrace.triggerSummary}
                  </div>
                  <span className="font-mono text-xs text-[#64748B] ae-tabular">
                    bizId: {activeTrace.bizId}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
                  <span>活动：{activeTrace.activityId}</span>
                  <span>·</span>
                  <span>
                    用户：{activeTrace.userId}（{activeTrace.userNickname}）
                  </span>
                  <span>·</span>
                  <span>触发源：{activeTrace.triggerType}</span>
                </div>
                {activeTrace.interceptReason && (
                  <div className="mt-2 p-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-xs text-[#B91C1C]">
                    未达标 / 拦截原因：{activeTrace.interceptReason}
                  </div>
                )}
                {activeTrace.payload && Object.keys(activeTrace.payload).length > 0 && (
                  <pre className="mt-2 p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded text-[11px] font-mono text-[#334155] overflow-x-auto">
                    Payload: {JSON.stringify(activeTrace.payload)}
                  </pre>
                )}
              </div>

              {/* Step-by-Step Node Audit */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#475569]">
                  节点执行与表达式命中明细（{activeTrace.steps.length} 步）
                </h3>
                <div className="space-y-2">
                  {activeTrace.steps.map((s) => (
                    <div
                      key={`${s.nodeId}-${s.stepIndex}`}
                      className="bg-white border border-[#E2E8F0] rounded-lg p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A]">
                          {s.stepIndex + 1}. {s.nodeTitle}
                        </span>
                        <span
                          className={`font-medium ${
                            s.outcome === 'blocked' || s.outcome === 'error'
                              ? 'text-[#DC2626]'
                              : s.outcome === 'triggered'
                              ? 'text-[#2563EB]'
                              : 'text-[#16A34A]'
                          }`}
                        >
                          {s.outcome === 'triggered'
                            ? '触发起点'
                            : s.outcome === 'passed'
                            ? '判定通过'
                            : s.outcome === 'blocked'
                            ? '未满足/拦截'
                            : '执行完成'}
                        </span>
                      </div>
                      <p className="text-[#334155] mt-1">{s.message}</p>
                      {s.detail && (
                        <p className="text-[11px] font-mono text-[#64748B] mt-1 break-all">
                          {s.detail}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Immutable Asset Ledger Entries */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#475569]">
                  不可变资产流水账本（activity_asset_ledger）
                </h3>
                {activeTrace.ledgerEntries.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">本次触发未产生资产账本变动。</p>
                ) : (
                  <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                          <th className="py-2 px-3">资产</th>
                          <th className="py-2 px-3 text-right">变动</th>
                          <th className="py-2 px-3 text-right">可用余额</th>
                          <th className="py-2 px-3 text-right">累计获得</th>
                          <th className="py-2 px-3">摘要</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {activeTrace.ledgerEntries.map((le) => (
                          <tr key={le.id}>
                            <td className="py-2 px-3 font-medium text-[#0F172A]">{le.assetName}</td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-semibold ae-tabular ${
                                le.delta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                              }`}
                            >
                              {le.delta >= 0 ? `+${le.delta}` : le.delta}
                            </td>
                            <td className="py-2 px-3 text-right font-mono ae-tabular text-[#0F172A]">
                              {le.availableAfter}
                            </td>
                            <td className="py-2 px-3 text-right font-mono ae-tabular text-[#475569]">
                              {le.totalEarnedAfter}
                            </td>
                            <td className="py-2 px-3 text-[#64748B]">{le.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-[#94A3B8]">
              选择左侧一条轨迹查看全链路详情
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
