import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import { useAppTheme } from '@/lib/theme';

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
  const { shared } = useAppTheme();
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
            className="w-full max-w-md flex-row items-center gap-3 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-inverse-surface dark:bg-dark-inverse-surface px-4 py-2.5 shadow-xl"
          >
            {toast.tone === 'error' ? (
              <AlertCircle size={18} color={shared.likeActive} />
            ) : toast.tone === 'success' ? (
              <CheckCircle2 size={18} color={shared.storyUnviewed} />
            ) : (
              <Info size={18} color={shared.infoBlue} />
            )}
            <View className="flex-1">
              <Text className="text-sm font-semibold text-light-inverse-on-surface dark:text-dark-inverse-on-surface">
                {toast.title}
              </Text>
              {toast.description ? (
                <Text
                  className="mt-0.5 text-xs text-light-inverse-on-surface/75 dark:text-dark-inverse-on-surface/75"
                  numberOfLines={2}
                >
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
                className="rounded-full bg-light-inverse-primary dark:bg-dark-inverse-primary px-3 py-1"
              >
                <Text className="text-xs font-semibold text-light-on-background dark:text-dark-primary">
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
