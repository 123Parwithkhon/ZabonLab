import "@fontsource-variable/noto-sans";
import "../globals.css";

import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";

import { InstallApp } from "@/components/install-app";
import { routing } from "@/i18n/routing";

export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("App");
  return { title: { default: t("name"), template: `%s | ${t("name")}` }, description: t("description"), appleWebApp: { title: t("name") } };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return (
    <html lang={locale} className="antialiased">
      <body className="flex min-h-dvh flex-col text-lg leading-relaxed">
        <NextIntlClientProvider>
          {children}
          <InstallApp />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
