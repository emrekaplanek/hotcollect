import { ui as _ui, t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, useRouter } from "expo-router";
import React, { useState } from "react";
import { query, type Row as Data } from "@/lib/api";
import { can, type Session, useApp, useResource } from "@/lib/state";
import { day, moment } from "@/lib/tools";
import { Button, Empty, Pager, Panel, Resource, Screen, SearchBox, Sheet, T, Tap } from "@/ui/kit";
import { AiFeatures, PhotoStrip } from "./verification";

/** The backend decides too: other people's scans need the Admin role and their own permission. */
export const seesScans = (session: Session | null) => !!session?.admin && can(session, "ScansRead");
const name = (s: Data) => s.model_name || _t("m_ee7d4d75");
const member = (s: Data) => [s.member_name || _t("m_e2fd264f"), s.username && "@" + s.username].filter(Boolean).join(" · ");
const about = (s: Data) => _t("m_d31c2adc", {p0: moment(s.created_at), p1: _ui(s.scan_type === "Carded" ? "Kartonetli" : "Kartonetsiz"), p2: s.photo_count});
const expiry = (s: Data) => (s.expires_at ? `${day(s.expires_at)} tarihinde silinir` : _t("m_16a4dced"));

/** Own scans, or with `admin` everyone's. Members cannot delete: administrators review scans for misuse. */
export function ScansScreen({ admin }: { admin?: boolean }) {
  useHCTranslation(["common","scans"]);

  const { session, revision } = useApp();
  const router = useRouter();
  const allowed = !admin || seesScans(session);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [chosen, setChosen] = useState<Data | null>(null);
  const state = useResource<Data>(!allowed ? null : admin ? "/admin/scans?" + query({ page, q: term }) : "/recognitions?" + query({ page }), revision);
  const title = admin ? _t("m_935d8705") : _t("m_d7c3851e");
  if (!allowed) return <Screen title={title}><T>{_t("m_46b85ff9")}</T></Screen>;
  return (
    <Screen title={title} subtitle={admin ? _t("m_47f944b5") : _t("m_cc31d434")}>
      <T kind="muted">{_t("m_934d1619")}</T>
      {admin ? (
        <>
          <SearchBox value={q} onChange={setQ} placeholder={_t("m_265d82f5")} label={_t("m_fcc434af")} />
          <Button title={_t("m_9efb58a1")} onPress={() => (setTerm(q.trim().slice(0, 100)), setPage(1))} />
        </>
      ) : null}
      <Resource state={state}>
        {(d) => d.items.length ? (
          <>
            {d.items.map((s: Data) => (
              <Tap key={s.id} label={_t("m_57826482", {p0: name(s), p1: about(s)})} onPress={() => setChosen(s)}>
                <Panel>
                  <T kind="h3">{name(s)}</T>
                  {admin ? <T>{member(s)}</T> : null}
                  <T kind="small">{about(s)}</T>
                  <T kind="small">{expiry(s)}</T>
                </Panel>
              </Tap>
            ))}
            <Pager page={d.page} total={Number(d.total)} size={d.pageSize} setPage={setPage} />
          </>
        ) : (
          <Empty title={term ? _t("m_cb9efc7b") : _t("m_050adac7")}
            text={admin ? _t("m_23a5a832") : _t("m_427a3134")}
            action={admin ? undefined : _t("m_9f0fbc9c")} onAction={() => router.navigate("/scan")} />
        )}
      </Resource>
      {chosen ? <ScanDetail scan={chosen} admin={!!admin} close={() => setChosen(null)} /> : null}
    </Screen>
  );
}
function ScanDetail({ scan, admin, close }: { scan: Data; admin: boolean; close: () => void }) {
  useHCTranslation(["common","scans"]);

  const router = useRouter();
  // No revision here: a background refresh must not record a second view.
  const state = useResource<Data>(admin ? `/admin/scans/${scan.id}` : `/recognitions/${scan.id}`);
  return (
    <Sheet title={_t("m_7d96ac6d")} close={close}>
      {admin ? <T>{member(scan)}</T> : null}
      <T kind="small">{about(scan)} · {expiry(scan)}</T>
      <Resource state={state}>
        {(s) => (
          <>
            <PhotoStrip photos={s.photos ?? []} label={_t("m_19e5a0a4")} />
            <T kind="h3">{_t("m_f2b48889")}{s.result?.ai?.isMock ? " " + _t("m_bff03685") : ""}</T>
            <AiFeatures features={s.result?.ai?.features} />
            <T kind="h3">{_t("m_40a5fd74")}</T>
            {!s.result?.matches?.length ? <T>{_t("m_ee1cdea0")}</T> : null}
            {s.result?.matches?.map((m: Data) => (
              <Button key={m.variantId} title={_t("m_181d24fb", {p0: m.catalog?.title, p1: m.catalog?.release_year ?? _t("m_f621e557")})} onPress={() => (close(), router.push(`/vehicle/${m.variantId}` as Href))} />
            ))}
          </>
        )}
      </Resource>
    </Sheet>
  );
}
