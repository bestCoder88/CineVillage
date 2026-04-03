import { createContext, useEffect, useMemo, useState } from "react";
import { createAuthToken, registerCustomer } from "../api/auth.api";
import {
  clearAccessToken,
  clearCurrentCustomer,
  getAccessToken,
  getCurrentCustomer,
  getCustomerFromAccessToken,
  setAccessToken,
  setCurrentCustomer as persistCurrentCustomer,
} from "./authStore";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(getAccessToken());
  const [currentCustomer, setCurrentCustomer] = useState(() => getCurrentCustomer());
  const [loginNotice, setLoginNotice] = useState(null);

  function updateCurrentCustomer(customer) {
    setCurrentCustomer(customer || null);
    if (customer) {
      persistCurrentCustomer(customer);
    } else {
      clearCurrentCustomer();
    }
  }

  useEffect(() => {
    if (!token || currentCustomer) {
      return;
    }

    const fallbackCustomer = getCustomerFromAccessToken(token);
    if (fallbackCustomer) {
      updateCurrentCustomer(fallbackCustomer);
    }
  }, [token, currentCustomer]);

  async function signUp(input) {
    const response = await registerCustomer(input);
    const accessToken = response?.data?.token?.accessToken;

    if (accessToken) {
      setAccessToken(accessToken);
      setToken(accessToken);
      updateCurrentCustomer(
        response?.data?.customer || getCustomerFromAccessToken(accessToken),
      );
      setLoginNotice(null);
    }

    return response;
  }

  async function signIn(input) {
    const response = await createAuthToken(input);
    const accessToken = response?.data?.token?.accessToken;

    if (accessToken) {
      setAccessToken(accessToken);
      setToken(accessToken);
      updateCurrentCustomer(
        response?.data?.customer || getCustomerFromAccessToken(accessToken),
      );
      setLoginNotice(response?.data?.notices?.[0] || null);
    }

    return response;
  }

  function signOut() {
    clearAccessToken();
    clearCurrentCustomer();
    setToken(null);
    setCurrentCustomer(null);
    setLoginNotice(null);
  }

  function dismissLoginNotice() {
    setLoginNotice(null);
  }

  const value = useMemo(
    () => ({
      token,
      currentCustomer,
      isAuthenticated: Boolean(token),
      loginNotice,
      signUp,
      signIn,
      signOut,
      dismissLoginNotice,
    }),
    [token, currentCustomer, loginNotice],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
