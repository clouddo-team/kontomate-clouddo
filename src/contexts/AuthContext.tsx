import React, { createContext, useContext, ReactNode } from 'react';

/**
 * There is no login: KontoMate runs on the user's own computer (the desktop app's local server, or `npm run serve`)
 * for the one person using it, and the public demo runs in the browser. Everyone is the owner, user 1.
 * The local server keeps other programs out with its own token (server/http.ts); the optional app lock protects
 * the window from other people at the same computer.
 */
export type UserRole = 'owner';

export interface User {
  id: number;
  username: string;
  role: UserRole;
  name?: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** Reloads the app (in the demo: a fresh demo). */
  logout: () => void;
}

const LOCAL_USER: User = { id: 1, username: 'me', role: 'owner' };

const VALUE: AuthContextType = {
  user: LOCAL_USER,
  isAuthenticated: true,
  isLoading: false,
  logout: () => window.location.assign('/'),
};

const AuthContext = createContext<AuthContextType>(VALUE);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => (
  <AuthContext.Provider value={VALUE}>{children}</AuthContext.Provider>
);

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = (): AuthContextType => useContext(AuthContext);
