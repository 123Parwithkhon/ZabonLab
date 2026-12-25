import { CodeXml } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { cn } from "@/lib/utils";

export async function SiteFooter({ wide = false }: { wide?: boolean }) {
  const t = await getTranslations("App");
  return (
    <footer className="mt-auto border-t">
      <div
        className={cn(
          "mx-auto flex w-full flex-col gap-5 px-4 py-8 sm:flex-row sm:items-center sm:justify-between",
          wide ? "max-w-6xl sm:px-6" : "max-w-5xl",
        )}
      >
        <div className="max-w-md">
          <p className="font-semibold text-primary">{t("name")}</p>
          <p className="text-base text-muted-foreground">{t("description")}</p>
        </div>
        <p lang="en" className="flex items-center gap-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary text-white">
            <CodeXml className="size-6" />
          </span>
          <span className="grid leading-tight">
            <span className="text-sm text-muted-foreground">Developed by</span>{" "}
            <strong className="text-xl font-bold tracking-tight">Khan_Service</strong>
          </span>
        </p>
      </div>
    </footer>
  );
}
