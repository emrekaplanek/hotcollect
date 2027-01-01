import React from "react";
import { PackageCheck } from "lucide-react";
import { useResource, Resource } from "../App";
import { useLocale } from "../i18n";
import { t, getCulture } from "../locale";

export default function AdminRelease() {
  useLocale("common");
  const state = useResource("/admin/release");
  function date(value) {
    const parsed = value ? new Date(value) : null;
    return parsed && !Number.isNaN(parsed.getTime())
      ? <time dateTime={value} title={value}>{new Intl.DateTimeFormat(getCulture(), { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(parsed)}</time>
      : t("release.unavailable");
  }
  return <section className="admin-release" aria-label={t("release.title")}>
    <div className="admin-release-title"><PackageCheck size={19} aria-hidden="true"/><h2>{t("release.title")}</h2></div>
    <Resource state={state}>{info => <dl>
      <div><dt>{t("release.version")}</dt><dd>{info.version || t("release.unavailable")}{info.revision && <> <code title={info.revision}>{info.revision.slice(0, 7)}</code></>}</dd></div>
      <div><dt>{t("release.environment")}</dt><dd>{t(({production:"release.production",test:"release.test",local:"release.local",development:"release.local"})[info.stage] || "release.unknown")}</dd></div>
      <div><dt>{t("release.deployedAt")}</dt><dd>{date(info.deployedAt)}</dd></div>
      {info.builtAt && <div><dt>{t("release.builtAt")}</dt><dd>{date(info.builtAt)}</dd></div>}
    </dl>}</Resource>
  </section>;
}
