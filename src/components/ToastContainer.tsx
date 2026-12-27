import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X, ArrowRight } from 'lucide-react';
import { ToastMessage } from '../types/smk2';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  onJumpToElement?: (elementId: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
  onJumpToElement,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 w-full max-w-sm pointer-events-none no-print"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const iconMap = {
          info: <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />,
          success: <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />,
          warning: <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />,
          critical: <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />,
        }[t.severity];

        const borderColor = {
          info: 'border-sky-200',
          success: 'border-emerald-200',
          warning: 'border-amber-200',
          critical: 'border-rose-200',
        }[t.severity];

        return (
          <div
            key={t.id}
            className={`pointer-events-auto bg-white border ${borderColor} rounded-lg shadow-md p-3.5 animate-fade-slide`}
          >
            <div className="flex items-start gap-2.5">
              {iconMap}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900">{t.title}</p>
                <p className="text-xs text-slate-600 mt-0.5 leading-snug">{t.message}</p>
                {t.elementId && onJumpToElement && (
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToElement(t.elementId!);
                      onDismiss(t.id);
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#0B1426] hover:underline cursor-pointer"
                  >
                    Buka {t.elementId}
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                aria-label="Tutup notifikasi"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
