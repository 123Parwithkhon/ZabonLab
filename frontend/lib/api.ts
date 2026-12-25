import "server-only";

import { cookies } from "next/headers";

const apiUrl = process.env.API_URL ?? "http://127.0.0.1:8010";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; reason: "unauthorized" | "not_found" | "unavailable" };

/** Запрос к FastAPI со страницы на сервере: передаёт дальше cookie входа. */
export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  const cookie = (await cookies()).toString();
  try {
    const response = await fetch(`${apiUrl}${path}`, { headers: { cookie }, cache: "no-store" });
    if (response.status === 401) return { ok: false, reason: "unauthorized" };
    if (response.status === 404) return { ok: false, reason: "not_found" };
    if (!response.ok) return { ok: false, reason: "unavailable" };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
