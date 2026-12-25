import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Users } from "@/components/users";

export default async function UsersPage() {
  const t = await getTranslations("Users");
  return (
    <AppPage>
      {(user) => {
        if (user.role !== "admin") notFound();
        return (
          <>
            <h1 className="text-3xl font-semibold">{t("title")}</h1>
            <Users myId={user.id} />
          </>
        );
      }}
    </AppPage>
  );
}
