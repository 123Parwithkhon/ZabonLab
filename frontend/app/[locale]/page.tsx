import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { InstallButton } from "@/components/install-button";
import { Demo } from "@/components/landing/demo";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";

const band = "mx-auto w-full max-w-6xl px-4 sm:px-6";
const people = ["student", "teacher", "expert"] as const;
const steps = ["1", "2", "3", "4"] as const;
const facts = ["analysis", "private", "consent", "rules"] as const;
const modules = ["course", "terms", "writing", "ai", "dialects"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: { absolute: `${t("App.name")}: ${t("Landing.title")}` }, description: t("Landing.lead") };
}

export default async function LandingPage() {
  const t = await getTranslations();
  const signedIn = (await apiGet<User>("/me")).ok;
  const start = signedIn
    ? { href: "/dashboard", label: t("Landing.openDashboard") }
    : { href: "/register", label: t("Auth.register") };
  return (
    <>
      <SiteHeader home="/" wide>
        <Link href={signedIn ? "/dashboard" : "/login"} className={cn(buttonVariants({ variant: "outline" }))}>
          {signedIn ? t("Dashboard.title") : t("Auth.login")}
        </Link>
      </SiteHeader>
      <main>
        <section className={cn(band, "grid gap-6 py-12 sm:py-20")}>
          <h1 className="max-w-4xl text-4xl leading-[1.1] font-bold text-balance sm:text-6xl">{t("Landing.title")}</h1>
          <p className="max-w-2xl text-xl text-muted-foreground">{t("Landing.lead")}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={start.href} className={buttonVariants({ size: "lg" })}>
              {start.label}
              <ArrowRight aria-hidden />
            </Link>
            <a href="#how" className={cn(buttonVariants({ size: "lg", variant: "outline" }))}>
              {t("Landing.howLink")}
            </a>
            <InstallButton />
          </div>
        </section>

        <section className="bg-primary text-white">
          <div className={cn(band, "py-12 sm:py-16")}>
            <Demo />
          </div>
        </section>

        <section className={cn(band, "grid gap-4 py-14 sm:py-20 lg:grid-cols-2 lg:gap-14")}>
          <h2 className="text-3xl leading-tight font-bold text-balance sm:text-4xl">{t("Landing.about.title")}</h2>
          <div className="grid gap-4 text-xl">
            <p>{t("Landing.about.text")}</p>
            <p>{t("Landing.about.why")}</p>
          </div>
        </section>

        <section className={cn(band, "pb-14 sm:pb-20")}>
          <h2 className="mb-6 text-3xl leading-tight font-bold sm:text-4xl">{t("Landing.modulesTitle")}</h2>
          <ul className="divide-y border-y">
            {modules.map((key) => (
              <li key={key} className="grid grid-cols-1 items-center gap-6 py-8 sm:py-10 md:grid-cols-2 md:gap-14">
                <div className="grid gap-2">
                  <h3 className="text-2xl font-semibold">{t(`Modules.${key}.title`)}</h3>
                  <p className="text-muted-foreground">{t(`Landing.modules.${key}`)}</p>
                </div>
                <Specimen name={key} />
              </li>
            ))}
          </ul>
        </section>

        <section id="how" className="scroll-mt-4 bg-secondary">
          <div className={cn(band, "py-14 sm:py-20")}>
            <h2 className="mb-3 text-3xl leading-tight font-bold sm:text-4xl">{t("Landing.howTitle")}</h2>
            <p className="mb-10 max-w-2xl text-xl">{t("Landing.howText")}</p>
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-3 lg:gap-10">
              {people.map((role) => (
                <div key={role} className="grid content-start gap-5">
                  <div>
                    <h3 className="text-2xl font-semibold text-primary">{t(`Roles.${role}`)}</h3>
                    <p>{t(`Landing.people.${role}.text`)}</p>
                  </div>
                  <ol className="grid gap-4">
                    {steps.map((step) => (
                      <li key={step} className="grid grid-cols-[auto_1fr] gap-3">
                        <span
                          aria-hidden
                          className="grid size-8 place-items-center rounded-full bg-primary text-base font-semibold text-white"
                        >
                          {step}
                        </span>
                        <span>{t(`Landing.people.${role}.${step}`)}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={cn(band, "py-14 sm:py-20")}>
          <h2 className="mb-8 text-3xl leading-tight font-bold sm:text-4xl">{t("Landing.factsTitle")}</h2>
          <ul className="grid grid-cols-1 gap-x-14 gap-y-7 md:grid-cols-2">
            {facts.map((fact) => (
              <li key={fact} className="grid grid-cols-[auto_1fr] gap-3">
                <Check aria-hidden className="mt-1 size-6 text-primary" />
                <span>{t(`Landing.facts.${fact}`)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-primary text-white">
          <div className={cn(band, "grid justify-items-start gap-6 py-14 sm:py-20")}>
            <h2 className="max-w-3xl text-3xl leading-tight font-bold text-balance sm:text-4xl">{t("Landing.endTitle")}</h2>
            <p className="max-w-2xl text-xl">{t("Landing.endText")}</p>
            <Link
              href={start.href}
              className={cn(buttonVariants({ size: "lg" }), "bg-white text-primary hover:bg-white/90 focus-visible:ring-white")}
            >
              {start.label}
              <ArrowRight aria-hidden />
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter wide />
    </>
  );
}

/** Как выглядит работа в модуле: короткий пример вместо картинки. */
async function Specimen({ name }: { name: (typeof modules)[number] }) {
  const t = await getTranslations("Landing.example");
  const content: Record<typeof name, ReactNode> = {
    course: (
      <ol className="grid grid-cols-3 text-center text-base">
        {(["lesson", "task", "grade"] as const).map((item, index) => (
          <li key={item} className="relative isolate grid justify-items-center gap-2">
            {index > 0 && <span aria-hidden className="absolute top-[11px] right-[calc(50%+12px)] h-0.5 w-[calc(100%-24px)] bg-primary" />}
            <span aria-hidden className="relative size-6 rounded-full border-4 border-primary bg-white" />
            {t(item)}
          </li>
        ))}
      </ol>
    ),
    terms: (
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-1">
        <dt className="text-base text-muted-foreground">Тоҷикӣ</dt>
        <dd lang="tg" className="text-2xl font-semibold text-primary">
          Пойгоҳи додаҳо
        </dd>
        <dt className="text-base text-muted-foreground">Русский</dt>
        <dd lang="ru" className="text-xl">
          База данных
        </dd>
        <dt className="text-base text-muted-foreground">English</dt>
        <dd lang="en" className="text-xl">
          Database
        </dd>
      </dl>
    ),
    writing: (
      <p lang="tg" className="text-2xl sm:text-3xl">
        <span className="underline decoration-primary decoration-wavy underline-offset-8">Имруз</span>
        <ArrowRight aria-label="→" className="mx-3 inline size-6 text-primary" />
        <strong className="text-primary">Имрӯз</strong>
      </p>
    ),
    ai: (
      <div className="grid gap-3">
        <p lang="tg" className="text-xl">
          Калимаи «дарё» ба русӣ чӣ маъно дорад?
        </p>
        <p className="text-xl font-semibold">
          «Река» <span className="text-base font-normal text-muted-foreground">{t("hiddenModel")}</span>
        </p>
        <p className="flex flex-wrap gap-2 text-base">
          {(["right", "partial", "wrong"] as const).map((item) => (
            <span
              key={item}
              className={cn("rounded-md border px-3 py-1", item === "right" && "border-primary bg-primary text-white")}
            >
              {t(item)}
            </span>
          ))}
        </p>
      </div>
    ),
    dialects: <RegionDots label={t("map")} />,
  };
  return (
    <figure className="min-w-0">
      {content[name]}
      <figcaption className="mt-3 text-base text-muted-foreground">{t(name === "dialects" ? "map" : "label")}</figcaption>
    </figure>
  );
}

/** Координаты те же, что в database/zabonlab.sql: [tg, ru, широта, долгота]. */
const cities = [
  ["Душанбе", "Душанбе", 38.56, 68.78],
  ["Хуҷанд", "Худжанд", 40.28, 69.62],
  ["Бохтар", "Бохтар", 37.84, 68.78],
  ["Кӯлоб", "Куляб", 37.91, 69.78],
  ["Хоруғ", "Хорог", 37.49, 71.55],
  ["Панҷакент", "Пенджикент", 39.49, 67.61],
  ["Истаравшан", "Истаравшан", 39.91, 69.0],
  ["Исфара", "Исфара", 40.12, 70.63],
] as const;

async function RegionDots({ label }: { label: string }) {
  const locale = await getLocale();
  return (
    <svg viewBox="0 0 390 320" role="img" aria-label={label} className="w-full max-w-md">
      {cities.map(([tg, ru, latitude, longitude]) => {
        const x = (longitude - 67.4) * 77.7;
        const y = (40.5 - latitude) * 100;
        // Справа от этих двух городов стоит соседний, поэтому подпись слева.
        const left = ru === "Худжанд" || ru === "Бохтар";
        return (
          <g key={tg}>
            <circle cx={x} cy={y} r={7} className="fill-primary" />
            <text x={left ? x - 13 : x + 13} y={y + 5} textAnchor={left ? "end" : "start"} fontSize={16} className="fill-foreground">
              {locale === "tg" ? tg : ru}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
