import { BookOpen, FlaskConical, Languages, type LucideIcon, Map, PenLine, Scale } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AppPage, Section } from "@/components/app-page";
import { LessonList } from "@/components/course/lists";
import { RoleSwitcher } from "@/components/role-switcher";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { Group, Lesson, User } from "@/lib/types";

type ModuleKey = "course" | "lab" | "terms" | "writing" | "ai" | "dialects";

/** Когда модуль готов, добавьте ему href: карточка станет ссылкой вместо «Скоро». */
const modules: { key: ModuleKey; icon: LucideIcon; href?: string }[] = [
  { key: "course", icon: BookOpen, href: "/course" },
  { key: "lab", icon: FlaskConical, href: "/lab" },
  { key: "terms", icon: Languages, href: "/terms" },
  { key: "writing", icon: PenLine, href: "/writing" },
  { key: "ai", icon: Scale, href: "/ai" },
  { key: "dialects", icon: Map, href: "/dialects" },
];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Dashboard");
  return { title: t("title") };
}

export default async function DashboardPage() {
  return <AppPage>{(user) => <Dashboard user={user} />}</AppPage>;
}

async function Dashboard({ user }: { user: User }) {
  const t = await getTranslations();
  return (
    <>
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold break-words">{t("Dashboard.greeting", { name: user.full_name })}</h1>
        <p className="text-muted-foreground">
          {t("Dashboard.role")} <strong className="text-foreground">{t(`Roles.${user.role}`)}</strong>
        </p>
      </div>

      {user.is_admin && <RoleSwitcher role={user.role} />}

      {user.role === "student" && <Lessons />}
      {user.role === "teacher" && <Groups />}
      {user.role === "admin" && (
        <Link href="/users" className="justify-self-start text-primary underline underline-offset-4">
          {t("Users.title")}
        </Link>
      )}

      <Section title={t("Dashboard.modules")}>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map(({ key, icon: Icon, href }) => (
            <li key={key}>
              <Card className="relative h-full has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50">
                <CardHeader>
                  <Icon aria-hidden className="mb-2 size-6 text-primary" />
                  <CardTitle className="text-lg">{t(`Modules.${key}.title`)}</CardTitle>
                  <CardDescription className="text-base">{t(`Modules.${key}.text`)}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto">
                  {href ? (
                    <Link
                      href={href}
                      aria-label={t(`Modules.${key}.title`)}
                      className="text-primary underline underline-offset-4 outline-none after:absolute after:inset-0"
                    >
                      {t("Dashboard.open")}
                    </Link>
                  ) : (
                    <Badge variant="secondary">{t("Dashboard.soon")}</Badge>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

async function Lessons() {
  const t = await getTranslations();
  const lessons = await apiGet<Lesson[]>("/lessons");
  return (
    <Section title={t("Dashboard.lessons")}>
      {!lessons.ok ? (
        <p role="alert">{t("Errors.unavailable")}</p>
      ) : (
        <LessonList lessons={lessons.data} />
      )}
    </Section>
  );
}

async function Groups() {
  const t = await getTranslations();
  const groups = await apiGet<Group[]>("/groups");
  return (
    <Section title={t("Dashboard.groups")}>
      {!groups.ok ? (
        <p role="alert">{t("Errors.unavailable")}</p>
      ) : groups.data.length === 0 ? (
        <p className="text-muted-foreground">{t("Dashboard.groupsEmpty")}</p>
      ) : (
        <ul className="divide-y border-y">
          {groups.data.map((group) => (
            <li key={group.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
              <Link href={`/course/groups/${group.id}`} className="text-primary underline underline-offset-4">
                {group.name}
              </Link>
              <span className="text-sm text-muted-foreground">
                {t("Dashboard.students", { count: group.student_count })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
