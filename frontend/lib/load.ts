import "server-only";

import { notFound } from "next/navigation";

import { apiGet } from "@/lib/api";

/** Загружает запись по номеру из адреса страницы. null означает, что сервер не отвечает. */
export async function loadOr404<T>(path: string, id: string): Promise<T | null> {
  if (!/^\d{1,9}$/.test(id)) notFound();
  const result = await apiGet<T>(`${path}/${id}`);
  if (result.ok) return result.data;
  if (result.reason === "not_found") notFound();
  return null;
}
