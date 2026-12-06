import * as React from 'react';
import { Image, Modal, Pressable, View } from 'react-native';
import { X } from 'lucide-react-native';

export function LightboxModal({
  uri,
  onClose,
}: {
  uri: string | null;
  onClose: () => void;
}) {
  return (
    <Modal visible={Boolean(uri)} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/95 justify-center items-center">
        <Pressable
          onPress={onClose}
          className="absolute top-12 right-4 z-10 h-10 w-10 items-center justify-center rounded-full bg-zinc-900/80 border border-zinc-700"
          accessibilityLabel="Close image"
        >
          <X size={20} color="#ffffff" />
        </Pressable>
        {uri ? (
          <Image source={{ uri }} className="w-full h-4/5" resizeMode="contain" />
        ) : null}
      </View>
    </Modal>
  );
}
