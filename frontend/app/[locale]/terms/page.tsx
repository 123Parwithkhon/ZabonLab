import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AppPage, Section } from "@/components/app-page";
import { TermForm, TermReview, TermSearch } from "@/components/terms/terms";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { Term } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Modules");
  return { title: t("terms.title") };
}

export default async function TermsPage() {
  const t = await getTranslations();
  return (
    <AppPage>
      {(user) => (
        <>
          <h1 className="text-3xl font-semibold">{t("Modules.terms.title")}</h1>
          <TermSearch />
          {user.role === "expert" && <ReviewQueue />}
          {(user.role === "student" || user.role === "teacher") && (
            <>
              <MyTerms />
              <Section title={t("Terms.new")}>
                <p className="text-muted-foreground">{t("Terms.newHint")}</p>
                <TermForm />
              </Section>
            </>
          )}
        </>
      )}
    </AppPage>
  );
}

async function ReviewQueue() {
  const t = await getTranslations();
  const terms = await apiGet<Term[]>("/terms/review");
  return (
    <Section title={t("Terms.review")}>
      {!terms.ok ? (
        <p role="alert">{t("Errors.unavailable")}</p>
      ) : terms.data.length === 0 ? (
        <p className="text-muted-foreground">{t("Terms.reviewEmpty")}</p>
      ) : (
        terms.data.map((term) => <TermReview key={term.id} term={term} />)
      )}
    </Section>
  );
}

async function MyTerms() {
  const t = await getTranslations();
  const terms = await apiGet<Term[]>("/terms/mine");
  if (!terms.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  if (terms.data.length === 0) return null;
  return (
    <Section title={t("Terms.mine")}>
      <ul className="divide-y border-y">
        {terms.data.map((term) => (
          <li key={term.id} className="grid grid-cols-1 gap-1 py-3">
            <span className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span lang="tg" className="min-w-0 break-words">
                {term.term_tg}
              </span>
              <span className="text-base text-muted-foreground">{t(`Terms.status.${term.status}`)}</span>
            </span>
            {term.review_comment && (
              <span className="break-words">
                <strong>{t("Terms.expertComment")}</strong> {term.review_comment}
              </span>
            )}
            {term.status !== "approved" && (
              <Link href={`/terms/${term.id}`} className="justify-self-start text-primary underline underline-offset-4">
                {t("Terms.edit")}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
