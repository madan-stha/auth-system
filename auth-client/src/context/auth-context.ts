import { createContext, useContext } from "react";
import type { User } from "../api/auth";

export type { Role, User } from "../api/auth";

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  /** Ends this device's session. */
  logout: () => Promise<void>;
  /** Ends every session of the user, including this one. */
  logoutAll: () => Promise<void>;
  fetchProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>(
  {} as AuthContextType
);

export const useAuth = () => useContext(AuthContext);
