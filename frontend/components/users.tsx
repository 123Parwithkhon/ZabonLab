"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/native";
import { type ErrorCode, postJson, useApi } from "@/lib/client-api";
import type { ManagedUser } from "@/lib/types";

const roles = ["student", "teacher", "expert", "admin"] as const;

export function Users({ myId }: { myId: number }) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const result = useApi<ManagedUser[]>(`/users?${new URLSearchParams({ q: query })}`);
  return (
    <div className="grid grid-cols-1 gap-6">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(String(new FormData(event.currentTarget).get("q")).trim());
        }}
        className="grid max-w-xl gap-2"
      >
        <Label htmlFor="q">{t("Users.search")}</Label>
        <div className="flex gap-2">
          <Input id="q" name="q" type="search" maxLength={190} />
          <Button type="submit">{t("Lab.search")}</Button>
        </div>
        <p className="text-base text-muted-foreground">{t("Users.newest")}</p>
      </form>
      {result === null && <p>{t("Lab.loading")}</p>}
      {result && !result.ok && <p role="alert">{t(`Errors.${result.error}`)}</p>}
      {result?.ok && result.data.length === 0 && <p className="text-muted-foreground">{t("Users.empty")}</p>}
      {result?.ok && (
        <ul className="divide-y border-y empty:hidden">
          {result.data.map((user) => (
            <UserRow key={user.id} user={user} isMe={user.id === myId} />
          ))}
        </ul>
      )}
    </div>
  );
}

function UserRow({ user, isMe }: { user: ManagedUser; isMe: boolean }) {
  const t = useTranslations();
  const [state, setState] = useState<"saved" | ErrorCode | null>(null);
  const [link, setLink] = useState<string | null>(null);

  async function makeLink() {
    const result = await postJson<{ token: string }>(`/users/${user.id}/reset-link`, null);
    if (result.ok) setLink(`${window.location.origin}/${user.locale}/reset#token=${result.data.token}`);
    else setState(result.error);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = { role: data.get("role"), is_active: data.get("is_active") === "on" };
    const result = await postJson<null>(`/users/${user.id}`, body, "PATCH");
    setState(result.ok ? "saved" : result.error);
  }

  return (
    <li className="grid grid-cols-1 items-center gap-3 py-3 lg:grid-cols-[1fr_auto]">
      <span className="min-w-0 break-words">
        {user.full_name} <span className="text-base text-muted-foreground">{user.email}</span>
      </span>
      {isMe ? (
        <span className="text-muted-foreground">
          {t(`Roles.${user.role}`)}, {t("Users.you")}
        </span>
      ) : (
        <form onSubmit={save} onChange={() => setState(null)} className="flex flex-wrap items-center gap-3">
          <Select name="role" defaultValue={user.role} aria-label={t("Users.role", { name: user.full_name })} className="w-auto">
            {roles.map((role) => (
              <option key={role} value={role}>
                {t(`Roles.${role}`)}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-base">
            <input type="checkbox" name="is_active" defaultChecked={user.is_active} className="size-5 accent-primary" />
            {t("Users.active")}
          </label>
          <Button type="submit" variant="outline">
            {t("Users.save")}
          </Button>
          <Button type="button" variant="ghost" onClick={makeLink}>
            {t("Users.resetLink")}
          </Button>
          {state === "saved" && <span role="status">{t("Users.saved")}</span>}
          {state && state !== "saved" && (
            <span role="alert" className="text-destructive">
              {t(`Errors.${state}`)}
            </span>
          )}
        </form>
      )}
      {link && (
        <div className="grid gap-2 lg:col-span-2">
          <Label htmlFor={`link-${user.id}`}>{t("Users.resetLinkHint")}</Label>
          <Input id={`link-${user.id}`} readOnly value={link} onFocus={(event) => event.target.select()} />
        </div>
      )}
    </li>
  );
}
