import React, { useState, useEffect, useCallback } from "react";
import {
  refreshAccessToken,
  setAccessToken,
  setSessionExpiredHandler,
} from "../api/axiosClient";
import { authApi } from "../api/auth";
import { AuthContext, type User } from "./auth-context";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const login = async (email: string, password: string) => {
    const res = await authApi.login(email, password);
    setAccessToken(res.access_token);
    setUser(res.user);
  };

  const register = async (email: string, password: string, name?: string) => {
    await authApi.register(email, password, name || undefined);
  };

  const fetchProfile = useCallback(async () => {
    setUser(await authApi.me());
  }, []);

  /** Clears local state even if the server call fails (e.g. offline). */
  const endLocalSession = () => {
    setAccessToken(null);
    setUser(null);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } finally {
      endLocalSession();
    }
  };

  const logoutAll = async () => {
    try {
      await authApi.logoutAll();
    } finally {
      endLocalSession();
    }
  };

  // If a refresh fails later (session expired, revoked from another device,
  // or ended by reuse detection), drop the user so routes redirect to login.
  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
    return () => setSessionExpiredHandler(null);
  }, []);

  // Try to restore the session from the refresh cookie when the app loads.
  // refreshAccessToken() shares one in-flight request, so StrictMode running
  // this effect twice doesn't spend the single-use refresh token twice.
  useEffect(() => {
    const restoreSession = async () => {
      try {
        await refreshAccessToken();
        setUser(await authApi.me());
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, logoutAll, fetchProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
};
