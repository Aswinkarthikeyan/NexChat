import axios, { AxiosError } from 'axios';
import { API_BASE_URL } from '../utils/format';

export const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  withCredentials: true,
  timeout: 20000,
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
