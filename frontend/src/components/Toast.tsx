import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

interface ToastState {
  text: string;
  action?: { label: string; run: () => void };
}
const ERROR_EVENT = "rtf27-error";

/** Usable outside React (the query client): shows the message as a toast. */
export const notifyError = (text: string) => window.dispatchEvent(new CustomEvent(ERROR_EVENT, { detail: text }));

const Ctx = createContext<(t: ToastState) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number>();
  const show = useCallback((t: ToastState) => {
    window.clearTimeout(timer.current);
    setToast(t);
    timer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);
  useEffect(() => {
    const onError = (e: Event) => show({ text: (e as CustomEvent<string>).detail });
    window.addEventListener(ERROR_EVENT, onError);
    return () => window.removeEventListener(ERROR_EVENT, onError);
  }, [show]);
  return (
    <Ctx.Provider value={show}>
      {children}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast.text}</span>
          {toast.action && (
            <button
              className="btn small"
              onClick={() => {
                toast.action?.run();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
