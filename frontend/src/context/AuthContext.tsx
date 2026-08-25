import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { ROLE_STORAGE_KEY, TOKEN_STORAGE_KEY } from "../api/client";
import { login as loginRequest } from "../api/auth";
import type { UserRole } from "../api/types";

interface AuthContextValue {
  isAuthenticated: boolean;
  /**
   * Which role the person picked at login, for UI purposes ONLY (which
   * nav links/buttons show up). This is NOT verified by the server --
   * /auth/login's response is just {access_token, token_type}, with no
   * endpoint to ask "who am I / what's my real role" (adding one would
   * have meant modifying the backend beyond what was agreed). Real
   * authorization always happens server-side via the existing RBAC
   * checks: if this guess is wrong, an action fails with a clear 403,
   * it doesn't silently succeed or misbehave.
   */
  roleHint: UserRole | null;
  login: (email: string, password: string, roleHint: UserRole) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [roleHint, setRoleHint] = useState<UserRole | null>(
    () => (localStorage.getItem(ROLE_STORAGE_KEY) as UserRole | null) ?? null
  );

  const login = useCallback(async (email: string, password: string, selectedRole: UserRole) => {
    const result = await loginRequest(email, password);
    localStorage.setItem(TOKEN_STORAGE_KEY, result.access_token);
    localStorage.setItem(ROLE_STORAGE_KEY, selectedRole);
    setToken(result.access_token);
    setRoleHint(selectedRole);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(ROLE_STORAGE_KEY);
    setToken(null);
    setRoleHint(null);
  }, []);

  return (
    <AuthContext.Provider value={{ isAuthenticated: !!token, roleHint, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
