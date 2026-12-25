"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Время в часовом поясе читателя. Пояс известен только браузеру, поэтому до загрузки показано UTC. */
export function LocalTime({ value }: { value: string }) {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  // Для tg-TJ сервер и браузер пишут дату по-разному, поэтому для обоих языков один вид: 31.12.2030, 18:00.
  const text = new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: inBrowser ? undefined : "UTC",
  }).format(new Date(value));
  return <time dateTime={value}>{text}</time>;
}
