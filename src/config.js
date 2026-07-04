import Constants from "expo-constants";

// Override per-environment in app.json (extra.apiUrl), e.g. your machine's
// LAN IP when testing on a physical device, or 10.0.2.2 for Android emulator.
export const API_URL = Constants.expoConfig.extra.apiUrl;
