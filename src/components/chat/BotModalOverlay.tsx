import * as React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bot, X } from 'lucide-react-native';
import { getWsClient } from '@/hooks/useWs';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import {
  sendBotInteraction,
  type BotModalPrompt,
} from '@/lib/bot-interactions-api';

export function BotModalOverlay() {
  const { showToast } = useToast();
  const [modalPrompt, setModalPrompt] = React.useState<BotModalPrompt | null>(null);
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    const ws = getWsClient();
    const off = ws.on('bot.modal.open', (raw: any) => {
      const payload = (raw?.payload ?? raw) as BotModalPrompt | undefined;
      const rawFields = payload?.form?.fields ?? payload?.fields;
      if (!payload?.interactionId || !Array.isArray(rawFields)) return;
      const initial: Record<string, string> = {};
      for (const f of rawFields) {
        const fid = f.id ?? f.customId ?? '';
        if (fid) initial[fid] = f.value ?? '';
      }
      setValues(initial);
      setModalPrompt({
        ...payload,
        title: payload.form?.title ?? payload.title,
        id: payload.id ?? payload.form?.id ?? payload.customId,
        fields: rawFields,
      });
    });
    return () => {
      off();
    };
  }, []);

  const handleSubmit = async () => {
    if (!modalPrompt) return;
    for (const f of modalPrompt.fields) {
      const fid = f.id ?? f.customId ?? '';
      if (f.required && !(values[fid] || '').trim()) {
        showToast('Missing field', `${f.label} is required`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const formId = modalPrompt.id ?? modalPrompt.customId ?? `form_${modalPrompt.interactionId}`;
      await sendBotInteraction({
        type: 'form_submit',
        botId: modalPrompt.botId,
        conversationId: modalPrompt.conversationId,
        id: formId,
        customId: formId,
        fields: values,
        parentInteractionId: modalPrompt.interactionId,
      });
      setModalPrompt(null);
    } catch (err: any) {
      showToast('Submit failed', err?.message || 'Could not submit modal', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={Boolean(modalPrompt)}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => setModalPrompt(null)}
    >
      <SafeAreaView className="flex-1 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <View className="flex-row items-center gap-2 flex-1">
            <Bot size={18} color="#6366f1" />
            <View className="flex-1">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                {modalPrompt?.title || 'Bot Form'}
              </Text>
              {Boolean(modalPrompt?.botName) && (
                <Text className="text-xs text-zinc-500">{modalPrompt?.botName}</Text>
              )}
            </View>
          </View>
          <Pressable onPress={() => setModalPrompt(null)} className="p-1.5">
            <X size={20} color="#71717a" />
          </Pressable>
        </View>

        <ScrollView className="flex-1 p-4" contentContainerClassName="gap-4">
          {(modalPrompt?.fields || []).map((field) => {
            const fid = field.id ?? field.customId ?? field.label;
            return (
            <View key={fid} className="gap-1.5">
              <Text className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                {field.label}
                {field.required ? ' *' : ''}
              </Text>
              <TextInput
                value={values[fid] ?? ''}
                onChangeText={(txt) =>
                  setValues((prev) => ({ ...prev, [fid]: txt }))
                }
                placeholder={field.placeholder || ''}
                placeholderTextColor="#71717a"
                multiline={field.style === 'paragraph'}
                maxLength={field.maxLength}
                className={`rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 ${
                  field.style === 'paragraph' ? 'min-h-[110px]' : ''
                }`}
              />
            </View>
            );
          })}
        </ScrollView>

        <View className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex-row gap-3">
          <View className="flex-1">
            <Button
              title="Cancel"
              variant="secondary"
              disabled={submitting}
              onPress={() => setModalPrompt(null)}
            />
          </View>
          <View className="flex-1">
            <Button
              title={submitting ? 'Submitting...' : 'Submit'}
              loading={submitting}
              onPress={() => void handleSubmit()}
            />
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
