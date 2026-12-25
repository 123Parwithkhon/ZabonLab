import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { TermForm } from "@/components/terms/terms";
import { Link } from "@/i18n/navigation";
import { loadOr404 } from "@/lib/load";
import type { Term } from "@/lib/types";

export default async function EditTermPage({ params }: PageProps<"/[locale]/terms/[id]">) {
  const { id } = await params;
  return (
    <AppPage>
      {(user) => {
        if (user.role !== "student" && user.role !== "teacher") notFound();
        return <EditTerm id={id} />;
      }}
    </AppPage>
  );
}

async function EditTerm({ id }: { id: string }) {
  const t = await getTranslations();
  const term = await loadOr404<Term>("/terms", id);
  if (!term) return <p role="alert">{t("Errors.unavailable")}</p>;
  if (term.status === "approved") notFound();
  return (
    <>
      <div className="grid gap-2">
        <Link href="/terms" className="text-primary underline underline-offset-4">
          {t("Modules.terms.title")}
        </Link>
        <h1 className="text-3xl font-semibold">{t("Terms.edit")}</h1>
        {term.review_comment && (
          <p className="break-words">
            <strong>{t("Terms.expertComment")}</strong> {term.review_comment}
          </p>
        )}
      </div>
      <TermForm term={term} />
    </>
  );
}
