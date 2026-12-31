import { getTranslations } from "next-intl/server";

export async function ForbiddenNotice() {
  const t = await getTranslations("adminPage");
  return (
    <p role="alert" className="rounded-lg border border-warn bg-surface-2 px-4 py-3 text-base text-warn-text">
      {t("forbidden")}
    </p>
  );
}
