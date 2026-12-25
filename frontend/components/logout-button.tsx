"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";

export function LogoutButton() {
  const t = useTranslations();
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function logout() {
    const response = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (!response?.ok) {
      setFailed(true);
      return;
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" onClick={logout}>
        <LogOut aria-hidden />
        <span className="max-sm:sr-only">{t("Auth.logout")}</span>
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t("Errors.unavailable")}
        </p>
      )}
    </>
  );
}
