import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';

export type ToastTone = 'default' | 'success' | 'error';

interface ToastState {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastContextValue {
  showToast: (
    title: string,
    description?: string,
    tone?: ToastTone,
    action?: { label: string; onPress: () => void }
  ) => void;
}

const ToastContext = React.createContext<ToastContextValue>({
  showToast: () => undefined,
});

export function useToast() {
  return React.useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = React.useState<ToastState | null>(null);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = React.useCallback(
    (
      title: string,
      description?: string,
      tone: ToastTone = 'default',
      action?: { label: string; onPress: () => void }
    ) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      const id = Date.now();
      setToast({
        id,
        title,
        description,
        tone,
        actionLabel: action?.label,
        onAction: action?.onPress,
      });
      timerRef.current = setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
      }, action ? 5000 : 3000);
    },
    []
  );

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast ? (
        <View
          pointerEvents="box-none"
          className="absolute top-12 left-4 right-4 z-50 items-center"
        >
          <Pressable
            onPress={() => setToast(null)}
            className="w-full max-w-md flex-row items-center gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 shadow-xl"
          >
            {toast.tone === 'error' ? (
              <AlertCircle size={18} color="#ef4444" />
            ) : toast.tone === 'success' ? (
              <CheckCircle2 size={18} color="#10b981" />
            ) : (
              <Info size={18} color="#3b82f6" />
            )}
            <View className="flex-1">
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {toast.title}
              </Text>
              {toast.description ? (
                <Text className="mt-0.5 text-xs text-zinc-500" numberOfLines={2}>
                  {toast.description}
                </Text>
              ) : null}
            </View>
            {toast.actionLabel && toast.onAction ? (
              <Pressable
                onPress={() => {
                  const fn = toast.onAction;
                  setToast(null);
                  fn?.();
                }}
                className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-2.5 py-1.5"
              >
                <Text className="text-xs font-semibold text-white dark:text-zinc-900">
                  {toast.actionLabel}
                </Text>
              </Pressable>
            ) : null}
          </Pressable>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}
