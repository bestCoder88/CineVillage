import { AuthProvider } from "../auth/AuthContext";

export function AppProviders({ children }) {
  return <AuthProvider>{children}</AuthProvider>;
}
