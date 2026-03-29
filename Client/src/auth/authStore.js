import { AUTH_TOKEN_KEY } from "../config/constants";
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
