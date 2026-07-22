import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// On web, AsyncStorage is backed by localStorage, which is shared across
// every tab on the same origin — logging in as a different role in one tab
// silently changes every other open tab on refresh. sessionStorage is scoped
// per tab (cleared when that tab closes, not shared with other tabs), which
// is what we actually want for testing multiple roles side by side.
// Native has no concept of "tabs", so it keeps using the real AsyncStorage.
const webStorage = {
  getItem: async (key) => window.sessionStorage.getItem(key),
  multiSet: async (pairs) => {
    pairs.forEach(([key, value]) => window.sessionStorage.setItem(key, value));
  },
  multiRemove: async (keys) => {
    keys.forEach((key) => window.sessionStorage.removeItem(key));
  },
};

export default Platform.OS === "web" ? webStorage : AsyncStorage;
