"use client";

import { useEffect, useState } from "react";

import ru from "@/messages/ru.json";

export type ErrorCode = keyof typeof ru.Errors;

export type ClientResult<T> = { ok: true; data: T } | { ok: false; error: ErrorCode };

const isErrorCode = (value: unknown): value is ErrorCode => typeof value === "string" && value in ru.Errors;

/** Запрос из браузера. Сервер отвечает кодом ошибки, текст на нужном языке берётся из messages. */
export async function clientFetch<T>(path: string, init?: RequestInit): Promise<ClientResult<T>> {
  try {
    const response = await fetch(`/api${path}`, init);
    if (response.ok) {
      const text = await response.text();
      return { ok: true, data: (text ? JSON.parse(text) : null) as T };
    }
    if (response.status === 401 && !path.startsWith("/auth/")) return { ok: false, error: "session_ended" };
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    if (isErrorCode(body?.detail)) return { ok: false, error: body.detail };
    return { ok: false, error: response.status < 500 ? "invalid_form" : "unavailable" };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}

export const postJson = <T,>(path: string, body: unknown, method = "POST") =>
  clientFetch<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Загружает данные при смене path. Пока ответа для этого path нет, возвращает null. */
export function useApi<T>(path: string | null): ClientResult<T> | null {
  const [state, setState] = useState<{ path: string; result: ClientResult<T> } | null>(null);
  useEffect(() => {
    if (path === null) return;
    let current = true;
    void clientFetch<T>(path).then((result) => {
      if (current) setState({ path, result });
    });
    return () => {
      current = false;
    };
  }, [path]);
  return state !== null && state.path === path ? state.result : null;
}
