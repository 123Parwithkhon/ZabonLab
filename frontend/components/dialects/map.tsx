"use client";

import "leaflet/dist/leaflet.css";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import type { Region } from "@/lib/types";

/** Карта показывает только районы. Тот же список есть рядом текстом. */
export function DialectMap({ regions }: { regions: Region[] }) {
  const t = useTranslations("Dialects");
  const locale = useLocale();
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let cancelled = false;
    let destroy = () => {};
    // Leaflet обращается к window, поэтому загружается только в браузере.
    void import("leaflet").then(({ default: L }) => {
      if (cancelled) return;
      const map = L.map(element, { scrollWheelZoom: false }).setView([38.8, 70.6], 6);
      destroy = () => map.remove();
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 12,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      const color = getComputedStyle(element).getPropertyValue("--primary");
      for (const region of regions) {
        const label = document.createElement("span");
        label.textContent = `${locale === "tg" ? region.name_tg : region.name_ru}: ${t("count", { count: region.recordings })}`;
        L.circleMarker([region.latitude, region.longitude], {
          radius: region.recordings > 0 ? 10 : 6,
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: region.recordings > 0 ? 0.8 : 0.1,
        })
          .bindPopup(label)
          .addTo(map);
      }
    });
    return () => {
      cancelled = true;
      destroy();
    };
  }, [regions, locale, t]);

  return <div ref={container} role="region" aria-label={t("map")} className="isolate h-96 w-full rounded-lg border" />;
}
