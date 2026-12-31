import { type Href, useRouter } from "expo-router";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { can, useApp, useResource } from "@/lib/state";
import { day, statuses } from "@/lib/tools";
import { ProfileSettings } from "@/screens/profile-settings";
import { LegalLinks } from "@/screens/legal";
import { ConvertPoints } from "@/screens/pro-offer";
import { DeleteAccount } from "@/screens/delete-account";
import { Disclosure } from "@/screens/saved-filters";
import { Sessions } from "@/screens/sessions";
import { AccountStanding } from "@/screens/standing";
import { PointsBadge } from "@/screens/topbar";
import { Badge, Button, confirm, opts, Panel, Resource, Row, Screen, Select, Steps, T, Tap } from "@/ui/kit";
import type { ThemeChoice } from "@/ui/theme";

const megabytes = (bytes: number) => (bytes / 1048576).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
export default function Settings() {
  const { session, pro, theme, setTheme, act, busy, revision, signOut } = useApp();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const points = useResource<Data>("/hot-points", revision);
  const history = useResource<Data>(`/hot-points/history?page=${page}`, revision);
  const photos = useResource<Data[]>("/my-photos", revision);
  const storage = useResource<Data>("/photo-storage", revision);
  const links = ([
    ["/pro", pro ? "Pro üyeliğim" : "Pro'ya yükselt", true], ["/garage-settings", "Garaj ayarları", true], ["/community", "Topluluk", true], ["/admin/moderation", "Topluluk moderasyonu", can(session, "ModerationReview")], ["/lists", "Listelerim", true], ["/stats", "İstatistikler", true],
    ["/scans", "Taramalarım", true], ["/requests", "Doğrulama Taleplerim", true], ["/notifications", "Bildirimler", true], ["/help", "Yardım ve Gizlilik", true], ["/admin", "Admin Paneli", !!(session?.admin || session?.moderator)],
  ] as [string, string, boolean][]).filter(([, , show]) => show);
  return (
    <Screen title="Ayarlarım" subtitle={session?.name ?? undefined}>
      {session?.email ? <T kind="small">{session.email}</T> : null}
      {session?.admin ? <Badge text="Yönetici hesabı" tone="accent" /> : null}
      <AccountStanding />
      <Panel>
        <Resource state={points} rows={1}>{(d) => <Row><PointsBadge total={d.total} /><T kind="strong">Hot Point</T></Row>}</Resource>
        <T>İlk onaylanan araç fotoğrafı katkın 1 Hot Point kazandırır. Aynı araç veya görsel tekrar puan kazandırmaz. Ücretsiz yapay zekâ hakkın bitince 1 puan bir tarama yapar.</T>
        <ConvertPoints />
        <Button kind="link" title="Puanlar nasıl çalışır?" onPress={() => router.push("/help")} style={{ alignSelf: "flex-start" }} />
        <Disclosure title="Puan geçmişi">
          <Resource state={history} rows={1}>
            {(d) => (
              <>
                {d.items?.length ? d.items.map((e: Data, i: number) => <Tap key={i} label={`${e.title}, ${e.points} Hot Point`} disabled={!e.variant_id} onPress={() => router.push(`/vehicle/${e.variant_id}`)} style={{ minHeight: 44, justifyContent: "center" }}><T>{e.title}</T><T kind="small">{e.points > 0 ? "+" : ""}{e.points} Hot Point · {day(e.created_at)}</T></Tap>)
                  : <T kind="muted">Henüz puan kazanmadın. Araç detayından fotoğraf katkısı yapabilirsin.</T>}
                <Steps page={page} setPage={setPage} more={!!d.hasMore} />
              </>
            )}
          </Resource>
        </Disclosure>
      </Panel>
      <Panel>
        <T kind="h2">Görünüm</T>
        <Select label="Tema tercihi" options={opts([["system", "Sistem Tercihi"], ["light", "Açık Tema"], ["dark", "Koyu Tema"]])} value={theme} onChange={(v) => setTheme(v as ThemeChoice)} />
      </Panel>
      <Disclosure title="Garajın ve sayfalar">{links.map(([to, title]) => <Button key={to} title={title} onPress={() => router.push(to as Href)} />)}</Disclosure>
      <ProfileSettings />
      <Sessions />
      <T kind="h2">Fotoğraflarım ve paylaşım izinlerim</T>
      {Number(storage.data?.limit) > 0 ? <T kind="muted">Fotoğraf alanın: {megabytes(storage.data!.used)} / {megabytes(storage.data!.limit)} MB dolu. Yayımlanan katalog fotoğrafların bu alana sayılmaz.</T> : null}
      <Resource state={photos} rows={1}>
        {(rows) => rows.length ? rows.map((p) => (
          <Panel key={p.id}>
            <T kind="strong">{statuses[p.status] || p.status}</T>
            <T kind="muted">{p.consent ? "Genel katalog paylaşım izni verildi." : "Genel paylaşım izni yok."}</T>
            <Row wrap>
              <Button compact title="Aracı Gör" onPress={() => router.push(`/vehicle/${p.variant_id}`)} />
              {p.status !== "Removed" ? <Button compact kind="danger" title="Fotoğrafı Sil / İzni Geri Çek" disabled={busy} onPress={() => confirm("Fotoğrafı sil", "Fotoğraf silinsin ve varsa katalog paylaşım izni geri çekilsin mi?", "Sil", () => void act(() => request("/photos/" + p.id, undefined, "DELETE"), "Fotoğraf kaldırıldı, paylaşım izni geri çekildi."))} /> : null}
            </Row>
          </Panel>
        )) : <T kind="muted">Henüz fotoğraf yüklemedin.</T>}
      </Resource>
      <Panel>
        <T kind="h2">Hesap ve veri</T>
        <T>Fotoğrafların varsayılan olarak kişiseldir. Araç tanımada görseller onayınla Google Gemini’ye gönderilir, 30 gün saklanır ve kötüye kullanımı önlemek için yetkili yöneticiler inceleyebilir. Katalog katkılarını yönetici inceler.</T>
        <T>{session?.mock ? "Demo modu açık. Görseller Gemini tarafından analiz edilmez." : "Gemini sonuçları tahmindir; katalog eşleşmelerini sen onaylarsın."}</T>
        <Button title="Oturumu Kapat" disabled={busy} onPress={() => confirm("Oturumu kapat", "Bu cihazdaki oturumun kapatılsın mı?", "Oturumu kapat", () => void signOut())} />
        <LegalLinks />
        <DeleteAccount />
      </Panel>
    </Screen>
  );
}
