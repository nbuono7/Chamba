import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
// Native tokens live in Keychain/Keystore. Browser preview keeps sessions only in memory.
const memory = new Map<string, string>();
export const storage = {
  get: async (key: string) =>
    Platform.OS === "web"
      ? memory.get(key) || null
      : SecureStore.getItemAsync(key),
  set: async (key: string, value: string) => {
    if (Platform.OS === "web") memory.set(key, value);
    else await SecureStore.setItemAsync(key, value);
  },
  remove: async (key: string) => {
    if (Platform.OS === "web") memory.delete(key);
    else await SecureStore.deleteItemAsync(key);
  },
};
