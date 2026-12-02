export const TOKEN_KEY = "tensae.token";
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function authToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = authToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (response.status === 204) return undefined as T;

  const payload = (await response.json().catch(() => null)) as {
    error?: { code?: string; message?: string; details?: unknown };
  } | null;

  if (!response.ok) {
    if (response.status === 401 && !path.endsWith("/auth/login") && typeof window !== "undefined") {
      window.dispatchEvent(new Event("tensae:unauthorized"));
    }
    throw new ApiError(
      response.status,
      payload?.error?.code ?? "REQUEST_FAILED",
      payload?.error?.message ?? "Request failed",
      payload?.error?.details,
    );
  }

  return payload as T;
}

export async function apiBlob(path: string): Promise<Blob> {
  const headers = new Headers();
  const token = authToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_URL}${path}`, { headers });
  if (!response.ok) {
    throw new ApiError(response.status, "REQUEST_FAILED", "Could not load the file");
  }
  return response.blob();
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const details = error.details as
      | { fieldErrors?: Record<string, string[] | undefined>; formErrors?: string[] }
      | undefined;
    const form = details?.formErrors?.find((message) => message.length > 0);
    if (form) return form;
    if (details?.fieldErrors) {
      for (const [field, messages] of Object.entries(details.fieldErrors)) {
        const message = messages?.[0];
        if (message) return `${field}: ${message}`;
      }
    }
    return error.message;
  }
  if (error instanceof TypeError) return "Cannot reach the API. Start the backend and try again.";
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}
