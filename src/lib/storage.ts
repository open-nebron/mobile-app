import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const memoryFallback = new Map<string, string>();

function isSecureStoreAvailable(): boolean {
  return (
    typeof SecureStore?.getItemAsync === 'function' &&
    typeof SecureStore?.setItemAsync === 'function' &&
    typeof window === 'undefined'
  );
}

export async function getSecureItem(key: string): Promise<string | null> {
  try {
    if (typeof SecureStore?.getItemAsync === 'function') {
      const val = await SecureStore.getItemAsync(key);
      if (val !== null) return val;
    }
  } catch {
    // Fallback to AsyncStorage / memory (e.g. web or test runtime)
  }
  try {
    if (typeof AsyncStorage?.getItem === 'function') {
      return await AsyncStorage.getItem(key);
    }
  } catch {
    // Ignore AsyncStorage runtime errors
  }
  return memoryFallback.get(key) ?? null;
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  memoryFallback.set(key, value);
  try {
    if (typeof SecureStore?.setItemAsync === 'function') {
      await SecureStore.setItemAsync(key, value);
      return;
    }
  } catch {
    // Fallback on web / unsupported platforms
  }
  try {
    if (typeof AsyncStorage?.setItem === 'function') {
      await AsyncStorage.setItem(key, value);
    }
  } catch {
    // Ignore
  }
}

export async function deleteSecureItem(key: string): Promise<void> {
  memoryFallback.delete(key);
  try {
    if (typeof SecureStore?.deleteItemAsync === 'function') {
      await SecureStore.deleteItemAsync(key);
    }
  } catch {
    // Ignore
  }
  try {
    if (typeof AsyncStorage?.removeItem === 'function') {
      await AsyncStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export { isSecureStoreAvailable };
