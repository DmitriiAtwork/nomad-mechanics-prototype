// Хранилища устройства: токены — SecureStore (Keychain/Keystore), прочее — AsyncStorage.
// В веб-рендере (только для иллюстраций, не нативная сборка) SecureStore недоступен — используется AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { KV } from '@/core/outbox';

export const kv: KV = {
  get: (k) => AsyncStorage.getItem(k),
  set: (k, v) => AsyncStorage.setItem(k, v),
  remove: (k) => AsyncStorage.removeItem(k),
};

const secureOk = Platform.OS === 'ios' || Platform.OS === 'android';

export const secure: KV = {
  get: (k) => (secureOk ? SecureStore.getItemAsync(k) : AsyncStorage.getItem(`secure:${k}`)),
  set: (k, v) => (secureOk ? SecureStore.setItemAsync(k, v) : AsyncStorage.setItem(`secure:${k}`, v)),
  remove: (k) => (secureOk ? SecureStore.deleteItemAsync(k) : AsyncStorage.removeItem(`secure:${k}`)),
};
