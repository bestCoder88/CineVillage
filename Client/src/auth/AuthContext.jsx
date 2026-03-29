import { createContext, useMemo, useState } from "react";
import { createAuthToken, registerCustomer } from "../api/auth.api";
import { clearAccessToken, getAccessToken, setAccessToken } from "./authStore";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(getAccessToken());
  const [currentCustomer, setCurrentCustomer] = useState(null);

  async function signUp(input) {
    const response = await registerCustomer(input);
    const accessToken = response?.data?.token?.accessToken;

    if (accessToken) {
      setAccessToken(accessToken);
      setToken(accessToken);
      setCurrentCustomer(response?.data?.customer || null);
    }

    return response;
  }

  async function signIn(input) {
    const response = await createAuthToken(input);
    const accessToken = response?.data?.token?.accessToken;

    if (accessToken) {
      setAccessToken(accessToken);
      setToken(accessToken);
      setCurrentCustomer(response?.data?.customer || null);
    }

    return response;
  }

  function signOut() {
    clearAccessToken();
    setToken(null);
    setCurrentCustomer(null);
  }

  const value = useMemo(
    () => ({
      token,
      currentCustomer,
      isAuthenticated: Boolean(token),
      signUp,
      signIn,
      signOut,
    }),
    [token, currentCustomer],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
