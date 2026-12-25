"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

/** Открывает сообщение об установке из components/install-app.tsx. В самом приложении кнопки нет. */
export function InstallButton() {
  const t = useTranslations("Install");
  return (
    <Button
      id="install-app"
      type="button"
      size="lg"
      variant="outline"
      className="[@media(display-mode:standalone)]:hidden"
      onClick={() => window.dispatchEvent(new Event("installopen"))}
    >
      <Download aria-hidden />
      {t("download")}
    </Button>
  );
}
