import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
// Native credentials use Keychain/Keystore; browser sessions survive closing the tab.
const persistent = (key: string) => key === "session" || key === "appearance";
const memory = new Map<string, string>();
export const storage = {
  get: async (key: string) =>
    Platform.OS === "web"
      ? persistent(key) ? localStorage.getItem("chamba-mobile-" + key) : memory.get(key) || null
      : SecureStore.getItemAsync(key),
  set: async (key: string, value: string) => {
    if (Platform.OS === "web") { if (persistent(key)) localStorage.setItem("chamba-mobile-" + key, value); else memory.set(key, value); }
    else await SecureStore.setItemAsync(key, value);
  },
  remove: async (key: string) => {
    if (Platform.OS === "web") { if (persistent(key)) localStorage.removeItem("chamba-mobile-" + key); else memory.delete(key); }
    else await SecureStore.deleteItemAsync(key);
  },
};
