import React, { useEffect } from 'react';
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'error';
  text: string;
}

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((t) => setTimeout(() => onDismiss(t.id), 3200));
    return () => timers.forEach(clearTimeout);
  }, [toasts, onDismiss]);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-center gap-2.5 px-4 py-2.5 bg-white border border-[#E2E8F0] rounded-lg shadow-md text-sm text-[#0F172A]"
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />}
          {t.type === 'info' && <Info className="w-4 h-4 text-[#2563EB] shrink-0" />}
          {t.type === 'error' && <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />}
          <span className="flex-1 text-xs font-medium">{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-[#94A3B8] hover:text-[#475569] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
