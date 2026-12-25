"use client";

import { Download, EllipsisVertical, Share, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import "@/lib/install";

const KEY = "zabonlab-install-later";
const PAUSE = 14 * 24 * 60 * 60 * 1000;

function postponed(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < PAUSE;
  } catch {
    return false;
  }
}

function isApple(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** Предлагает поставить сайт как приложение на телефон или компьютер. В установленном приложении не показывается. */
export function InstallApp() {
  const t = useTranslations("Install");
  // button: установит сам браузер; в остальных случаях показываем, куда нажать: кнопки у браузера нет.
  const [way, setWay] = useState<"button" | "apple" | "menu" | "desktop" | null>(null);

  useEffect(() => {
    // Нужен, чтобы без интернета открывалась понятная страница. По http с телефона недоступен.
    void navigator.serviceWorker?.register("/sw.js").catch(() => undefined);

    const installed =
      matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && navigator.standalone === true);
    if (installed) return;

    const phone = matchMedia("(pointer: coarse)").matches;
    const offer = () => {
      if (!postponed()) setWay("button");
    };
    // По кнопке на странице сообщение открывается всегда, даже если раньше выбрали «Позже».
    const open = () => setWay(window.installEvent ? "button" : isApple() && phone ? "apple" : phone ? "menu" : "desktop");
    const hide = () => setWay(null);
    addEventListener("installready", offer);
    addEventListener("installopen", open);
    addEventListener("appinstalled", hide);
    // На компьютере само сообщение появляется, только если браузер умеет устанавливать.
    const timer = setTimeout(() => {
      if (!postponed() && (phone || window.installEvent)) open();
    }, 2500);
    return () => {
      clearTimeout(timer);
      removeEventListener("installready", offer);
      removeEventListener("installopen", open);
      removeEventListener("appinstalled", hide);
    };
  }, []);

  if (way === null) return null;

  function later() {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      // Хранилище закрыто: просто предложим ещё раз в следующий раз.
    }
    setWay(null);
  }

  async function install() {
    const event = window.installEvent;
    // Приглашение браузера срабатывает только один раз.
    window.installEvent = undefined;
    later();
    await event?.prompt();
  }

  return (
    <section
      aria-label={t("title")}
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 mx-auto grid max-w-md gap-3 rounded-2xl md:right-6 md:left-auto md:w-md border bg-background p-4 shadow-xl motion-safe:animate-in motion-safe:slide-in-from-bottom-6 max-md:[body:has([data-tabbar])_&]:bottom-[calc(4.75rem+env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        <span aria-hidden lang="tg" className="grid size-12 place-items-center rounded-xl bg-primary text-2xl font-bold text-white">
          Ӯ
        </span>
        <div>
          <p className="leading-snug font-semibold">{t("title")}</p>
          <p className="text-base leading-snug text-muted-foreground">{t("text")}</p>
        </div>
        <button type="button" onClick={later} aria-label={t("later")} className="-mt-2 -mr-2 grid size-11 place-items-center">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {way === "button" ? (
        <div className="grid grid-cols-2 gap-3">
          <Button onClick={install}>
            <Download aria-hidden />
            {t("install")}
          </Button>
          <Button variant="outline" onClick={later}>
            {t("later")}
          </Button>
        </div>
      ) : (
        <p className="flex items-center gap-3 rounded-lg bg-secondary p-3 text-base leading-snug">
          {way === "apple" ? (
            <Share aria-hidden className="size-6 shrink-0 text-primary" />
          ) : (
            <EllipsisVertical aria-hidden className="size-6 shrink-0 text-primary" />
          )}
          {t(way)}
        </p>
      )}
    </section>
  );
}
