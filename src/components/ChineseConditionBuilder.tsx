import React, { useMemo } from 'react';
import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { ConditionOperator, ConditionRule } from '../types/engine';
import {
  FlowDataFieldOption,
  formatConditionRuleChinese,
  getAllowedOperatorsForType,
} from '../utils/flowDataCatalog';
import { createUid } from '../utils/storage';

interface ChineseConditionBuilderProps {
  title: string;
  description?: string;
  rules: ConditionRule[];
  logic: 'all' | 'any';
  fields: FlowDataFieldOption[];
  onChange: (rules: ConditionRule[], logic: 'all' | 'any') => void;
  emptyText?: string;
}

export const ChineseConditionBuilder: React.FC<ChineseConditionBuilderProps> = ({
  title,
  description,
  rules,
  logic,
  fields,
  onChange,
  emptyText = '暂未设置条件，默认直接执行。',
}) => {
  const groupedFields = useMemo(() => {
    const groups: Array<{ group: string; items: FlowDataFieldOption[] }> = [];
    const map = new Map<string, FlowDataFieldOption[]>();
    for (const f of fields) {
      let arr = map.get(f.group);
      if (!arr) {
        arr = [];
        map.set(f.group, arr);
        groups.push({ group: f.group, items: arr });
      }
      arr.push(f);
    }
    return groups;
  }, [fields]);

  const handleAddRule = () => {
    const firstField = fields[0];
    if (!firstField) return;
    const allowedOps = getAllowedOperatorsForType(firstField.valueType);
    const defaultOp: ConditionOperator =
      firstField.valueType === 'number' ? 'gte' : allowedOps[0]?.value || 'eq';
    const nextRule: ConditionRule = {
      id: createUid('cond'),
      fieldKey: firstField.key,
      operator: defaultOp,
      value: firstField.defaultValue,
    };
    onChange([...rules, nextRule], logic);
  };

  const handleChangeField = (ruleId: string, nextFieldKey: string) => {
    const nextField = fields.find((f) => f.key === nextFieldKey);
    if (!nextField) return;
    const allowedOps = getAllowedOperatorsForType(nextField.valueType);
    onChange(
      rules.map((r) => {
        if (r.id !== ruleId) return r;
        const opStillValid = allowedOps.some((o) => o.value === r.operator);
        const nextOp: ConditionOperator = opStillValid
          ? r.operator
          : nextField.valueType === 'number'
          ? 'gte'
          : allowedOps[0]?.value || 'eq';
        return {
          ...r,
          fieldKey: nextFieldKey,
          operator: nextOp,
          value: nextField.defaultValue,
        };
      }),
      logic
    );
  };

  const handleUpdateRule = (ruleId: string, patch: Partial<ConditionRule>) => {
    onChange(
      rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
      logic
    );
  };

  const handleDeleteRule = (ruleId: string) => {
    onChange(
      rules.filter((r) => r.id !== ruleId),
      logic
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
          <span className="text-xs font-semibold text-[#0F172A] truncate">{title}</span>
          {rules.length > 0 && (
            <span className="text-[10px] font-mono text-[#2563EB] bg-[#EFF6FF] px-1.5 py-0.5 rounded shrink-0">
              {rules.length} 项
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleAddRule}
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#2563EB] hover:bg-[#EFF6FF] rounded-md shrink-0 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
          添加条件
        </button>
      </div>

      {description && (
        <p className="text-[11px] text-[#64748B] leading-relaxed">{description}</p>
      )}

      {rules.length > 1 && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
          <span className="text-[11px] text-[#475569]">多条条件关系</span>
          <div className="inline-flex items-center gap-1 p-0.5 bg-[#E2E8F0]/70 rounded-md">
            {(
              [
                { id: 'all', label: '需全部满足' },
                { id: 'any', label: '满足任一即可' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange(rules, opt.id)}
                className={`px-2 py-0.5 text-[11px] rounded transition-colors cursor-pointer ${
                  logic === opt.id
                    ? 'bg-white text-[#0F172A] font-medium shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {rules.length === 0 ? (
        <div className="p-2.5 bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-lg text-[11px] text-[#64748B] leading-relaxed">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-2">
          {rules.map((rule, idx) => {
            const field = fields.find((f) => f.key === rule.fieldKey);
            const allowedOps = getAllowedOperatorsForType(field?.valueType || 'string');
            return (
              <div
                key={rule.id}
                className="p-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#475569]">
                    条件 {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(rule.id)}
                    title="移除该条件"
                    className="p-0.5 text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Data Source Selector (Pure Chinese Labels) */}
                <div>
                  <label className="block text-[10px] text-[#64748B] mb-1">
                    判断数据来源（全流程数据）
                  </label>
                  <select
                    value={field ? rule.fieldKey : ''}
                    onChange={(e) => handleChangeField(rule.id, e.target.value)}
                    className="w-full px-2 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                  >
                    {!field && <option value="">请选择流程数据项...</option>}
                    {groupedFields.map((grp) => (
                      <optgroup key={grp.group} label={grp.group}>
                        {grp.items.map((item) => (
                          <option key={item.key} value={item.key}>
                            {item.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {/* Operator & Target Value */}
                <div className="grid grid-cols-5 gap-1.5">
                  <select
                    value={rule.operator}
                    onChange={(e) =>
                      handleUpdateRule(rule.id, {
                        operator: e.target.value as ConditionOperator,
                      })
                    }
                    className="col-span-2 px-2 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                  >
                    {allowedOps.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>

                  {field?.enumOptions ? (
                    <select
                      value={rule.value}
                      onChange={(e) => handleUpdateRule(rule.id, { value: e.target.value })}
                      className="col-span-3 px-2 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                    >
                      {field.enumOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field?.valueType === 'number' ? 'number' : 'text'}
                      value={rule.value}
                      onChange={(e) => handleUpdateRule(rule.id, { value: e.target.value })}
                      placeholder={field?.valueType === 'number' ? '输入目标数值' : '输入比对文本'}
                      className="col-span-3 px-2 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                    />
                  )}
                </div>
              </div>
            );
          })}

          {/* Natural Chinese Preview */}
          <div className="px-2.5 py-2 bg-[#EFF6FF]/60 border border-[#BFDBFE] rounded-lg text-[11px] text-[#1E3A8A] leading-relaxed">
            <span className="font-medium">条件预览：</span>
            {rules
              .map((r) => formatConditionRuleChinese(r, fields))
              .join(logic === 'any' ? ' 或 ' : ' 且 ')}
          </div>
        </div>
      )}
    </div>
  );
};
