import * as React from 'react';
import { Text, type TextProps } from 'react-native';
import { useRouter } from 'expo-router';
import { tokenizeSocialText } from '@/lib/social-tokens';
import { profileApi } from '@/lib/profile-api';
import { useToast } from '@/components/ui/Toast';

export interface RichTextProps extends TextProps {
  text: string;
}

export function RichText({ text, className = '', ...rest }: RichTextProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const segments = React.useMemo(() => tokenizeSocialText(text), [text]);

  const handlePressMention = async (username: string) => {
    try {
      const user = await profileApi.getPublicProfile(username);
      if (user?.userId) {
        router.push(`/users/${user.userId}` as never);
      }
    } catch {
      showToast('User not found', `@${username} is unavailable or private.`, 'error');
    }
  };

  return (
    <Text className={className} {...rest}>
      {segments.map((seg, idx) => {
        if (seg.type === 'mention') {
          return (
            <Text
              key={`m-${idx}-${seg.username}`}
              onPress={() => {
                void handlePressMention(seg.username);
              }}
              className="font-medium text-light-secondary dark:text-dark-secondary"
            >
              {seg.text}
            </Text>
          );
        }
        if (seg.type === 'hashtag') {
          return (
            <Text
              key={`h-${idx}-${seg.tag}`}
              onPress={() => router.push(`/hashtag/${encodeURIComponent(seg.tag)}` as never)}
              className="font-medium text-light-secondary dark:text-dark-secondary"
            >
              {seg.text}
            </Text>
          );
        }
        return <React.Fragment key={`t-${idx}`}>{seg.text}</React.Fragment>;
      })}
    </Text>
  );
}
