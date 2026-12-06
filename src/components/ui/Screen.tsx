import * as React from 'react';
import { KeyboardAvoidingView, Platform, View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export interface ScreenProps extends ViewProps {
  children: React.ReactNode;
  keyboardAvoiding?: boolean;
  edges?: Array<'top' | 'bottom' | 'left' | 'right'>;
  className?: string;
}

export function Screen({
  children,
  keyboardAvoiding = false,
  edges = ['top', 'left', 'right'],
  className = '',
  ...props
}: ScreenProps) {
  const content = (
    <View className={`flex-1 bg-zinc-50 dark:bg-zinc-950 ${className}`} {...props}>
      {children}
    </View>
  );

  return (
    <SafeAreaView
      edges={edges}
      className="flex-1 bg-zinc-50 dark:bg-zinc-950"
    >
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}
