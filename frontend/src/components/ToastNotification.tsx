import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "info";

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: ToastType = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => {
          const icon =
            t.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-[#20A779] shrink-0" />
            ) : t.type === "error" ? (
              <AlertCircle className="h-4 w-4 text-[#DF5B66] shrink-0" />
            ) : (
              <Info className="h-4 w-4 text-[#6554E8] shrink-0" />
            );
          return (
            <div
              key={t.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#E9EAF2] bg-white px-4 py-3 text-xs font-medium text-[#17172A] shadow-lg"
              role="status"
            >
              <div className="flex items-center gap-2">
                {icon}
                <span>{t.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="text-[#777B91] hover:text-[#17172A]"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
