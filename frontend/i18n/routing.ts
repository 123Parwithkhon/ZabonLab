import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["tg", "ru"],
  defaultLocale: "tg",
});

export type Locale = (typeof routing.locales)[number];
