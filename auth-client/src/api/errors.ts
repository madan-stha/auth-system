import axios from "axios";

/** Shape of every error response from the API. */
export interface ApiError {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

/** HTTP status of a failed API call, or undefined for network errors. */
export function getErrorStatus(err: unknown): number | undefined {
  return axios.isAxiosError(err) ? err.response?.status : undefined;
}

/** A readable message from an API error, or `fallback` if there isn't one. */
export function getErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError<ApiError>(err)) {
    if (!err.response) {
      return "Can't reach the server. Check your connection and try again.";
    }
    if (err.response.status === 429) {
      return "Too many attempts. Wait a minute and try again.";
    }
    const message = err.response.data?.message;
    if (message) return Array.isArray(message) ? message.join(". ") : message;
  }
  return fallback;
}
