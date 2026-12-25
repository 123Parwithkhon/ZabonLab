import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";

import ru from "@/messages/ru.json";
import tg from "@/messages/tg.json";

import { routing } from "./routing";

const messages = { tg, ru };

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return { locale, messages: messages[locale] };
});
