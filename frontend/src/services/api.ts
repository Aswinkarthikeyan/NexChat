import axios, { AxiosError } from 'axios';
import { API_BASE_URL } from '../utils/format';

const AUTH_TOKEN_KEY = 'howdy_auth_token';

export const getAuthToken = (): string | null => {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setAuthToken = (token?: string | null) => {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
};

export const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  withCredentials: true,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const extractApiError = (error: unknown, fallback = 'Something went wrong. Please try again.'): string => {
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<{ message?: string; errors?: Array<{ message: string }> }>;
    if (axiosErr.response?.data?.message) {
      return axiosErr.response.data.message;
    }
    if (axiosErr.response?.data?.errors?.[0]?.message) {
      return axiosErr.response.data.errors[0].message;
    }
    if (axiosErr.code === 'ECONNABORTED') {
      return 'Request timed out. Please check your connection.';
    }
    if (!axiosErr.response) {
      return 'Cannot reach the NEXCHAT server. Please verify backend services are running.';
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
};
