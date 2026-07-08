import { AUTH_CUSTOMER_KEY, AUTH_TOKEN_KEY } from "../config/constants";
import {
  getLocalStorageItem,
  removeLocalStorageItem,
  setLocalStorageItem,
} from "../lib/storage";

export function getAccessToken() {
  return getLocalStorageItem(AUTH_TOKEN_KEY);
}

export function setAccessToken(token) {
  if (!token) {
    return;
  }
  setLocalStorageItem(AUTH_TOKEN_KEY, token);
}

export function clearAccessToken() {
  removeLocalStorageItem(AUTH_TOKEN_KEY);
}

function safeParseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}


function decodeJwtPayload(token) { 
  const rawToken = String(token || "").trim();
  if (!rawToken || !rawToken.includes(".")) {
    return null;
  }

  const payloadSegment = rawToken.split(".")[1];
  if (!payloadSegment) {
    return null;
  }

  const normalized = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (normalized.length % 4)) % 4);

  try {
    const decoded = window.atob(`${normalized}${padding}`);
    return safeParseJson(decoded);
  } catch {
    return null;
  }
}

export function getCustomerFromAccessToken(token) {
  const payload = decodeJwtPayload(token);
  if (!payload) {
    return null;
  }

  const id = String(payload.sub || "").trim();
  const username = String(payload.username || "").trim();
  const email = String(payload.email || "").trim();

  if (!id || !username || !email) {
    return null;
  }

  return {
    id,
    username,
    email,
    phoneNumber: "",
    isActive: true,
  };
}

export function getCurrentCustomer() {
  const raw = getLocalStorageItem(AUTH_CUSTOMER_KEY);
  if (!raw) {
    return null;
  }

  const parsed = safeParseJson(raw);
  if (!parsed || typeof parsed !== "object") {
    return null;
  }

  const id = String(parsed.id || "").trim();
  const username = String(parsed.username || "").trim();
  const email = String(parsed.email || "").trim();

  if (!id || !username || !email) {
    return null;
  }

  return {
    id,
    username,
    email,
    phoneNumber: String(parsed.phoneNumber || "").trim(),
    isActive: parsed.isActive !== false,
  };
}

export function setCurrentCustomer(customer) {
  if (!customer || typeof customer !== "object") {
    return;
  }

  const normalized = {
    id: String(customer.id || "").trim(),
    username: String(customer.username || "").trim(),
    email: String(customer.email || "").trim(),
    phoneNumber: String(customer.phoneNumber || "").trim(),
    isActive: customer.isActive !== false,
  };

  if (!normalized.id || !normalized.username || !normalized.email) {
    return;
  }

  setLocalStorageItem(AUTH_CUSTOMER_KEY, JSON.stringify(normalized));
}

export function clearCurrentCustomer() {
  removeLocalStorageItem(AUTH_CUSTOMER_KEY);
}
