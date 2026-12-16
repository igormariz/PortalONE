import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ValidationAlertOptions = {
  title?: string;
  messages: string[];
  tone?: 'error' | 'warning' | 'success';
};

type AlertState = ValidationAlertOptions & { id: number };

type ValidationAlertContextValue = {
  showValidationAlert: (options: ValidationAlertOptions) => void;
  hideValidationAlert: () => void;
};

const ValidationAlertContext =
  createContext<ValidationAlertContextValue | null>(null);

const MAX_VISIBLE_MESSAGES = 5;

export function ValidationAlertProvider({ children }: { children: ReactNode }) {
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [closing, setClosing] = useState(false);
  const alertIdRef = useRef(0);
  const autoCloseTimerRef = useRef<number | null>(null);
  const removeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    if (removeTimerRef.current !== null) {
      window.clearTimeout(removeTimerRef.current);
      removeTimerRef.current = null;
    }
  }, []);

  const hideValidationAlert = useCallback(() => {
    clearTimers();
    setClosing(true);
    removeTimerRef.current = window.setTimeout(() => {
      setAlert(null);
      setClosing(false);
      removeTimerRef.current = null;
    }, 180);
  }, [clearTimers]);

  const showValidationAlert = useCallback(
    (options: ValidationAlertOptions) => {
      const messages = options.messages.filter((message) => message.trim());
      if (messages.length === 0) return;

      clearTimers();
      setClosing(false);
      alertIdRef.current += 1;
      setAlert({
        id: alertIdRef.current,
        title:
          options.title ??
          (options.tone === 'success'
            ? 'Tudo certo'
            : options.tone === 'warning'
              ? 'Confira os dados informados'
              : 'Verifique os campos obrigatórios'),
        messages,
        tone: options.tone ?? 'error',
      });
    },
    [clearTimers],
  );

  useEffect(() => {
    if (!alert) return;

    clearTimers();
    setClosing(false);
    autoCloseTimerRef.current = window.setTimeout(() => {
      setClosing(true);
      removeTimerRef.current = window.setTimeout(() => {
        setAlert(null);
        setClosing(false);
        removeTimerRef.current = null;
      }, 180);
    }, 5000);

    return clearTimers;
  }, [alert, clearTimers]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const visibleMessages = alert?.messages.slice(0, MAX_VISIBLE_MESSAGES) ?? [];
  const hiddenCount = Math.max(
    0,
    (alert?.messages.length ?? 0) - MAX_VISIBLE_MESSAGES,
  );
  const tone = alert?.tone ?? 'error';

  return (
    <ValidationAlertContext.Provider
      value={{ showValidationAlert, hideValidationAlert }}
    >
      {children}
      {alert && typeof document !== 'undefined'
        ? createPortal(
            <div
              data-floating-alert="true"
              data-floating-alert-tone={tone}
              className="pointer-events-none fixed top-4 left-1/2 z-[100] w-[calc(100vw-1.5rem)] max-w-lg -translate-x-1/2 px-0"
            >
              <div
                key={alert.id}
                role={tone === 'success' ? 'status' : 'alert'}
                aria-live={tone === 'success' ? 'polite' : 'assertive'}
                aria-atomic="true"
                style={{
                  animation: closing
                    ? 'floating-alert-out 180ms ease-in forwards'
                    : 'floating-alert-in 220ms ease-out',
                }}
                className={cn(
                  'pointer-events-auto relative max-w-full overflow-hidden rounded-xl border bg-background shadow-2xl',
                  tone === 'success'
                    ? 'border-emerald-300 ring-1 ring-emerald-200/70'
                    : tone === 'warning'
                      ? 'border-amber-300 ring-1 ring-amber-200/70'
                      : 'border-red-300 ring-1 ring-red-200/70',
                )}
              >
                <div className="flex items-start gap-3 p-4 pr-11">
                  <span
                    className={cn(
                      'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border',
                      tone === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : tone === 'warning'
                          ? 'border-amber-200 bg-amber-50 text-amber-700'
                          : 'border-red-200 bg-red-50 text-red-600',
                    )}
                  >
                    {tone === 'success' ? (
                      <CheckCircle2 className="size-4" />
                    ) : (
                      <AlertTriangle className="size-4" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-5 text-foreground">
                      {alert.title}
                    </p>

                    {visibleMessages.length === 1 ? (
                      <p className="mt-1 text-sm leading-5 text-muted-foreground">
                        {visibleMessages[0]}
                      </p>
                    ) : (
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm leading-5 text-muted-foreground">
                        {visibleMessages.map((message, index) => (
                          <li key={`${alert.id}-${index}`} className="break-words">
                            {message}
                          </li>
                        ))}
                        {hiddenCount > 0 ? (
                          <li className="font-medium text-foreground">
                            e mais {hiddenCount} campo
                            {hiddenCount === 1 ? '' : 's'}
                          </li>
                        ) : null}
                      </ul>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={hideValidationAlert}
                    className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-label="Fechar aviso"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <div className="absolute inset-x-0 bottom-0 h-1 bg-muted">
                  <div
                    key={`${alert.id}-progress`}
                    className={cn(
                      'h-full origin-left',
                      tone === 'success'
                        ? 'bg-emerald-500'
                        : tone === 'warning'
                          ? 'bg-amber-500'
                          : 'bg-red-500',
                    )}
                    style={{
                      animation: 'floating-alert-progress 5s linear forwards',
                    }}
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </ValidationAlertContext.Provider>
  );
}

export function useValidationAlert(): ValidationAlertContextValue {
  const context = useContext(ValidationAlertContext);

  if (!context) {
    throw new Error(
      'useValidationAlert must be used inside ValidationAlertProvider.',
    );
  }

  return context;
}
