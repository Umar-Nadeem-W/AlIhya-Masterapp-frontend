import { createContext, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TOKEN_KEY } from "../api/client";

const USER_KEY = "master_app_user";

// TODO: replace with a real POST /api/auth/login call once the backend
// schema/auth is wired back up. Until then, these test accounts map a
// username/password to one of the four roles.
const TEST_ACCOUNTS = [
  { username: "Student_test", password: "123s", role: "student" },
  { username: "Teacher_test", password: "123t", role: "teacher" },
  { username: "Editor_test", password: "123e", role: "editor" },
  { username: "Admin_test", password: "123a", role: "admin" },
];

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [token, storedUser] = await Promise.all([
        AsyncStorage.getItem(TOKEN_KEY),
        AsyncStorage.getItem(USER_KEY),
      ]);
      if (token && storedUser) {
        setUser(JSON.parse(storedUser));
      }
      setIsLoading(false);
    })();
  }, []);

  const login = async (username, password) => {
    const match = TEST_ACCOUNTS.find(
      (a) => a.username === username && a.password === password
    );
    if (!match) {
      throw new Error("Invalid username or password");
    }
    const loggedInUser = { username: match.username, role: match.role };
    await AsyncStorage.setItem(TOKEN_KEY, "dev-hardcoded-token");
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(loggedInUser));
    setUser(loggedInUser);
  };

  const logout = async () => {
    await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
    setUser(null);
  };

  const value = useMemo(() => ({ user, isLoading, login, logout }), [user, isLoading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
