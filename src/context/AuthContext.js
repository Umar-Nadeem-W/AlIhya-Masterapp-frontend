import { createContext, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import client, { TOKEN_KEY } from "../api/client";

const USER_KEY = "master_app_user";
const APPS_KEY = "master_app_apps";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [apps, setApps] = useState([]); // per-app grants: {app_id, app_name, role_id, role_name}
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [token, storedUser, storedApps] = await Promise.all([
        AsyncStorage.getItem(TOKEN_KEY),
        AsyncStorage.getItem(USER_KEY),
        AsyncStorage.getItem(APPS_KEY),
      ]);
      if (token && storedUser) {
        setUser(JSON.parse(storedUser));
        setApps(storedApps ? JSON.parse(storedApps) : []);
      }
      setIsLoading(false);
    })();
  }, []);

  const login = async (username, password) => {
    const { data } = await client.post("/api/auth/login", { username, password });
    await AsyncStorage.multiSet([
      [TOKEN_KEY, data.token],
      [USER_KEY, JSON.stringify(data.user)],
      [APPS_KEY, JSON.stringify(data.apps || [])],
    ]);
    setUser(data.user);
    setApps(data.apps || []);
  };

  const logout = async () => {
    await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY, APPS_KEY]);
    setUser(null);
    setApps([]);
  };

  // Per-app role: the caller's role_name in a given app (or null if no access).
  const roleForApp = (appName) => apps.find((a) => a.app_name === appName)?.role_name || null;

  const value = useMemo(
    () => ({ user, apps, isLoading, login, logout, roleForApp }),
    [user, apps, isLoading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
