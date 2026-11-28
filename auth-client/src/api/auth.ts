import axiosClient from "./axiosClient";

export type Role = "user" | "admin";

export interface User {
  id: number;
  email: string;
  name: string | null;
  role: Role;
  createdAt?: string;
  updatedAt?: string;
}

export interface Session {
  id: string;
  current: boolean;
  startedAt: string;
  lastActiveAt: string;
  expiresAt: string;
  userAgent: string | null;
  ip: string | null;
}

export interface UsersSummary {
  totalUsers: number;
  admins: number;
  newUsersLast7Days: number;
  activeSessions: number;
  generatedAt: string;
}

export interface LoginResponse {
  access_token: string;
  user: User;
}

/** Typed wrappers for every API endpoint the client uses. */
export const authApi = {
  login: (email: string, password: string) =>
    axiosClient
      .post<LoginResponse>("/auth/login", { email, password })
      .then((r) => r.data),

  register: (email: string, password: string, name?: string) =>
    axiosClient
      .post<User>("/users/register", { email, password, name })
      .then((r) => r.data),

  me: () => axiosClient.get<User>("/users/me").then((r) => r.data),

  logout: () => axiosClient.post("/auth/logout"),

  logoutAll: () =>
    axiosClient
      .post<{ revokedSessions: number }>("/auth/logout-all")
      .then((r) => r.data),

  sessions: () => axiosClient.get<Session[]>("/auth/sessions").then((r) => r.data),

  revokeSession: (id: string) => axiosClient.delete(`/auth/sessions/${id}`),

  summary: () =>
    axiosClient.get<UsersSummary>("/users/summary").then((r) => r.data),
};
