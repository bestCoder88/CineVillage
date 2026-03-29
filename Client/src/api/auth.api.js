import { request } from "../lib/httpClient";

export async function registerCustomer(payload) {
  return request("/api/customers", {
    method: "POST",
    body: payload,
  });
}

export async function createAuthToken(payload) {
  return request("/api/auth/tokens", {
    method: "POST",
    body: payload,
  });
}

export async function revokeCurrentAuthToken() {
  return request("/api/auth/tokens/current", {
    method: "DELETE",
    auth: true,
  });
}

export async function deleteMyAccount() {
  return request("/api/customers/me", {
    method: "DELETE",
    auth: true,
  });
}
