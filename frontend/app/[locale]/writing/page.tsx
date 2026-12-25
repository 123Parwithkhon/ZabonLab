import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AppPage, Section } from "@/components/app-page";
import { Checker } from "@/components/writing/checker";
import { RuleCard, RuleForm } from "@/components/writing/rules";
import { apiGet } from "@/lib/api";
import type { SpellingRuleWithWords } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Modules");
  return { title: t("writing.title") };
}

export default async function WritingPage() {
  const t = await getTranslations();
  return (
    <AppPage>
      {(user) => (
        <>
          <div className="grid gap-2">
            <h1 className="text-3xl font-semibold">{t("Modules.writing.title")}</h1>
            <p className="text-muted-foreground">{t("Writing.intro")}</p>
          </div>
          <Checker />
          <Rules canEdit={user.role === "expert"} />
        </>
      )}
    </AppPage>
  );
}

async function Rules({ canEdit }: { canEdit: boolean }) {
  const t = await getTranslations();
  const rules = await apiGet<SpellingRuleWithWords[]>("/spelling/rules");
  if (!rules.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <>
      <Section title={t("Writing.rules")}>
        {rules.data.length === 0 && <p className="text-muted-foreground">{t("Writing.rulesEmpty")}</p>}
        {rules.data.map((rule) => (
          <RuleCard key={rule.id} rule={rule} canEdit={canEdit} />
        ))}
      </Section>
      {canEdit && (
        <Section title={t("Writing.newRule")}>
          <RuleForm />
        </Section>
      )}
    </>
  );
}
