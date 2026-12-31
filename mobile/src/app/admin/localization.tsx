import React, { useState } from "react";
import { useRouter } from "expo-router";
import { t } from "@/lib/locale-core";
import { refreshContentTranslations, useLocale } from "@/lib/i18n";
import { useApp, useResource } from "@/lib/state";
import { request, type Row as Data } from "@/lib/api";
import {
  Screen,
  Panel,
  T,
  Button,
  Field,
  Select,
  Toggle,
  Resource,
  Steps,
  Sheet,
} from "@/ui/kit";
export default function Localizations() {
  useLocale();
  const kinds = [
    ["color", t("localization.color")],
    ["vehicle-type", t("localization.vehicle-type")],
    ["notification", t("localization.notification")],
  ] as const;
  const { revision, act } = useApp(),
    router = useRouter();
  const [page, setPage] = useState(1),
    [missing, setMissing] = useState(false),
    [edit, setEdit] = useState<Data | null>(null);
  const state = useResource<Data>(
    "/admin/localization?page=" + page + "&missing=" + missing,
    revision,
  );
  const start = (row: Data | null, culture: string) =>
    setEdit({
      kind: row?.kind || "color",
      key: row?.key || "",
      culture,
      title: row?.translations?.[culture]?.title || "",
      description: row?.translations?.[culture]?.description || "",
      version: row?.translations?.[culture]?.version || 0,
    });
  return (
    <Screen title={t("localization.title")}>
      <T>{t("localization.intro")}</T>
      <T kind="small">{t("localization.static")}</T>
      <Button
        title={t("localization.seo")}
        onPress={() => router.push("/admin/seo")}
      />
      <Button
        title={t("localization.new")}
        onPress={() => start(null, "en-US")}
      />
      <Toggle
        label={t("localization.onlyMissing")}
        value={missing}
        onChange={(v) => {
          setMissing(v);
          setPage(1);
        }}
      />
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.map((row: Data) => (
              <Panel key={row.kind + row.key}>
                <T kind="h3">{row.key}</T>
                <T kind="small">
                  {t(
                    Object.values(row.translations).filter((v: any) => v.title)
                      .length === 2
                      ? "localization.complete"
                      : "localization.missing",
                  )}
                </T>
                {["tr-TR", "en-US"].map((c) => (
                  <Button
                    key={c}
                    title={
                      (c === "tr-TR" ? "Türkçe" : "English") +
                      " · " +
                      (row.translations[c]?.title || "—")
                    }
                    onPress={() => start(row, c)}
                  />
                ))}
              </Panel>
            ))}
            {!d.items.length ? <T>{t("localization.empty")}</T> : null}
            <Steps page={page} setPage={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
      <Sheet
        title={edit?.culture === "tr-TR" ? "Türkçe" : "English"}
        visible={!!edit}
        close={() => setEdit(null)}
      >
        {edit ? (
          <>
            <Select
              label={t("localization.kind")}
              disabled={edit.version > 0}
              value={edit.kind}
              options={kinds.map(([value, label]) => ({ value, label }))}
              onChange={(kind) => setEdit({ ...edit, kind })}
            />
            <Field
              label={t("localization.key")}
              editable={!edit.version}
              value={edit.key}
              maxLength={160}
              onChangeText={(key) => setEdit({ ...edit, key })}
            />
            <Field
              label={t("localization.titleField")}
              value={edit.title}
              maxLength={300}
              onChangeText={(title) => setEdit({ ...edit, title })}
            />
            <Field
              label={t("localization.description")}
              value={edit.description}
              maxLength={2000}
              multiline
              onChangeText={(description) => setEdit({ ...edit, description })}
            />
            <Button
              title={t("m_80a231d5")}
              onPress={() =>
                void act(async () => {
                  await request("/admin/localization", edit, "PUT");
                  await refreshContentTranslations();
                  setEdit(null);
                }, t("localization.saved"))
              }
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
