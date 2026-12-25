import { getTranslations } from "next-intl/server";

import { AppPage, Section } from "@/components/app-page";
import { PasswordForm, ProfileForm } from "@/components/profile-forms";

export default async function ProfilePage() {
  const t = await getTranslations();
  return (
    <AppPage>
      {(user) => (
        <>
          <div className="grid gap-2">
            <h1 className="text-3xl font-semibold">{t("Profile.title")}</h1>
            <p className="break-words">{user.email}</p>
            <p className="text-muted-foreground">
              {t("Dashboard.role")} {t(`Roles.${user.role}`)}
            </p>
          </div>
          <ProfileForm user={user} />
          <Section title={t("Profile.changePassword")}>
            <p className="text-muted-foreground">{t("Profile.passwordNote")}</p>
            <PasswordForm />
          </Section>
        </>
      )}
    </AppPage>
  );
}
