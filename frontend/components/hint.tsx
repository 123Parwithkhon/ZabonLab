"use client";

import { Popover } from "@base-ui/react/popover";
import { CircleHelp } from "lucide-react";
import { useTranslations } from "next-intl";

import type ru from "@/messages/ru.json";

/** Короткое объяснение термина. Открывается нажатием, поэтому работает и на телефоне. */
export function Hint({ term }: { term: Exclude<keyof typeof ru.Hints, "label"> }) {
  const t = useTranslations("Hints");
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={t("label")}
        className="inline-flex size-8 items-center pointer-coarse:size-11 justify-center rounded-full align-middle text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CircleHelp aria-hidden className="size-5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} className="z-50">
          <Popover.Popup className="max-w-xs rounded-lg border bg-popover p-4 text-base shadow-md outline-none">
            {t(term)}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
