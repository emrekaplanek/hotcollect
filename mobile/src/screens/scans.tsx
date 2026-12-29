import { type Href, useRouter } from "expo-router";
import React, { useState } from "react";
import { query, type Row as Data } from "@/lib/api";
import { can, type Session, useApp, useResource } from "@/lib/state";
import { day, moment } from "@/lib/tools";
import { Button, Empty, Pager, Panel, Resource, Screen, SearchBox, Sheet, T, Tap } from "@/ui/kit";
import { AiFeatures, PhotoStrip } from "./verification";

/** The backend decides too: other people's scans need the Admin role and their own permission. */
export const seesScans = (session: Session | null) => !!session?.admin && can(session, "ScansRead");
const name = (s: Data) => s.model_name || "Tanımlanamayan araç";
const member = (s: Data) => [s.member_name || "Adı kayıtlı değil", s.username && "@" + s.username].filter(Boolean).join(" · ");
const about = (s: Data) => `${moment(s.created_at)} · ${s.scan_type === "Carded" ? "Kartonetli" : "Kartonetsiz"} · ${s.photo_count} fotoğraf`;
const expiry = (s: Data) => (s.expires_at ? `${day(s.expires_at)} tarihinde silinir` : "Doğrulama talebi sonuçlanana kadar saklanır");

/** Own scans, or with `admin` everyone's. Members cannot delete: administrators review scans for misuse. */
export function ScansScreen({ admin }: { admin?: boolean }) {
  const { session, revision } = useApp();
  const router = useRouter();
  const allowed = !admin || seesScans(session);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [chosen, setChosen] = useState<Data | null>(null);
  const state = useResource<Data>(!allowed ? null : admin ? "/admin/scans?" + query({ page, q: term }) : "/recognitions?" + query({ page }), revision);
  const title = admin ? "Üye taramaları" : "Taramalarım";
  if (!allowed) return <Screen title={title}><T>Bu alan için yönetici yetkisi gerekir.</T></Screen>;
  return (
    <Screen title={title} subtitle={admin ? "Bir taramayı açtığında bu işlem geçmişine yazılır. Taramalar 30 gün sonra silinir." : "Görsel analize gönderdiğin fotoğraflar 30 gün saklanır. Kötüye kullanımı önlemek için yetkili yöneticiler inceleyebilir."}>
      <T kind="muted">Kartondaki yazıdan cihazda bulunan araçlar burada görünmez, çünkü o fotoğraflar cihazdan çıkmaz.</T>
      {admin ? (
        <>
          <SearchBox value={q} onChange={setQ} placeholder="Ad veya kullanıcı adı" label="Üye ara" />
          <Button title="Ara" onPress={() => (setTerm(q.trim().slice(0, 100)), setPage(1))} />
        </>
      ) : null}
      <Resource state={state}>
        {(d) => d.items.length ? (
          <>
            {d.items.map((s: Data) => (
              <Tap key={s.id} label={`${name(s)}, ${about(s)}. Taramayı aç`} onPress={() => setChosen(s)}>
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
          <Empty title={term ? "Bu aramaya uygun tarama yok." : "Saklanan tarama yok."}
            text={admin ? "Üyelerin görsel analize gönderdiği taramalar burada görünür." : "Araç Tara ekranında görsel analize gönderdiğin fotoğraflar burada görünür."}
            action={admin ? undefined : "Araç Tara"} onAction={() => router.navigate("/scan")} />
        )}
      </Resource>
      {chosen ? <ScanDetail scan={chosen} admin={!!admin} close={() => setChosen(null)} /> : null}
    </Screen>
  );
}
function ScanDetail({ scan, admin, close }: { scan: Data; admin: boolean; close: () => void }) {
  const router = useRouter();
  // No revision here: a background refresh must not record a second view.
  const state = useResource<Data>(admin ? `/admin/scans/${scan.id}` : `/recognitions/${scan.id}`);
  return (
    <Sheet title="Tarama" close={close}>
      {admin ? <T>{member(scan)}</T> : null}
      <T kind="small">{about(scan)} · {expiry(scan)}</T>
      <Resource state={state}>
        {(s) => (
          <>
            <PhotoStrip photos={s.photos ?? []} label="Taranan fotoğraf" />
            <T kind="h3">Yapay zekânın gözlemleri{s.result?.ai?.isMock ? " · Demo" : ""}</T>
            <AiFeatures features={s.result?.ai?.features} />
            <T kind="h3">Katalog eşleşmeleri</T>
            {!s.result?.matches?.length ? <T>Eşleşen katalog kaydı yok.</T> : null}
            {s.result?.matches?.map((m: Data) => (
              <Button key={m.variantId} title={`${m.catalog?.title} · ${m.catalog?.release_year ?? "Yıl bilinmiyor"}`} onPress={() => (close(), router.push(`/vehicle/${m.variantId}` as Href))} />
            ))}
          </>
        )}
      </Resource>
    </Sheet>
  );
}
