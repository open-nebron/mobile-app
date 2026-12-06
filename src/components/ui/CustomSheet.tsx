import * as React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Button } from './Button';

export interface CustomSheetAction {
  label: string;
  icon?: React.ReactNode;
  destructive?: boolean;
  onPress: () => void;
}

export function ActionSheetModal({
  visible,
  title,
  subtitle,
  headerContent,
  actions,
  onClose,
}: {
  visible: boolean;
  title?: string;
  subtitle?: string;
  headerContent?: React.ReactNode;
  actions: CustomSheetAction[];
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/60" onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-5 pt-3 pb-8"
        >
          <View className="self-center w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mb-4" />
          {title ? (
            <View className="mb-3 px-1">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">{title}</Text>
              {subtitle ? <Text className="mt-0.5 text-xs text-zinc-500">{subtitle}</Text> : null}
            </View>
          ) : null}

          {headerContent ? <View className="mb-3">{headerContent}</View> : null}

          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 overflow-hidden">
            {actions.map((action, idx) => (
              <Pressable
                key={`${action.label}-${idx}`}
                onPress={() => {
                  onClose();
                  action.onPress();
                }}
                className={`flex-row items-center gap-3 px-4 py-3.5 active:bg-zinc-200/60 dark:active:bg-zinc-800 ${
                  idx > 0 ? 'border-t border-zinc-200 dark:border-zinc-800' : ''
                }`}
              >
                {action.icon}
                <Text
                  className={`text-sm font-semibold ${
                    action.destructive ? 'text-red-500' : 'text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {action.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Button variant="secondary" title="Cancel" className="mt-3" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 items-center justify-center bg-black/60 px-6" onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5"
        >
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">{title}</Text>
          <Text className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            {message}
          </Text>
          <View className="mt-5 flex-row gap-2.5">
            <Button variant="secondary" title={cancelLabel} className="flex-1" onPress={onClose} />
            <Button
              variant={destructive ? 'destructive' : 'primary'}
              title={confirmLabel}
              loading={loading}
              className="flex-1"
              onPress={() => {
                onClose();
                onConfirm();
              }}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
