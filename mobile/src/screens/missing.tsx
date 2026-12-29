import Constants from "expo-constants";
import { type Href, useRouter } from "expo-router";
import { ExternalLink, ImagePlus, PackageSearch, Sparkles, Star, Trash2 } from "lucide-react-native";
import React, { useState } from "react";
import { Image, Linking, Platform, View } from "react-native";
import { query, request, type Row as Data } from "@/lib/api";
import { payload, type Photo, photoUri, pickPhoto } from "@/lib/photo";
import { can, type Session, useApp, useColors, useResource } from "@/lib/state";
import { details, EDITABLE_FIELDS, isProductCode, moment, variantDetails } from "@/lib/tools";
import { Badge, Button, Check2, Field, IconButton, opts, Pager, Panel, Resource, Row, Screen, Select, Sheet, T, Tap } from "@/ui/kit";
import { radius } from "@/ui/theme";
import { ScanOption } from "./scan-options";
import { RemoteImage } from "@/ui/vehicle";

const MAX_PHOTOS = 3;
const MAX_ADMIN_PHOTOS = 8;
const packagings: Record<string, string> = { Carded: "Kartonetli", Loose: "Kartonetsiz" };
const clients: Record<string, string> = { web: "Web", ios: "iOS", android: "Android" };
const outcomes: Record<string, string> = { Open: "İnceleme bekliyor", Approved: "Kataloğa eklendi", Matched: "Katalogdaki araçla eşleştirildi", Rejected: "Reddedildi" };
const STATES = opts([["Open", "Bekleyen"], ["Closed", "Sonuçlanan"]]);
const nameOf = (r: Data) => details(r.model_name, r.sku) || "Adı yazılmamış araç";
/** The backend decides too: these reports need the Admin role and the catalog permission. */
export const seesMissing = (session: Session | null) => !!session?.admin && can(session, "CatalogManage");

type OfferProps = { images?: Photo[]; packaging?: "Carded" | "Loose" | "Unknown"; typed?: string; code?: string; ai?: Data | null; look?: "tile" | "now" };
/** "This car is missing from the catalog": photos and a name go to the admin panel. Nothing is asked from Gemini here.
 *  `ai` is what the member's own AI scan already read; every value stays editable. */
export function MissingVehicle({ look, ...props }: OfferProps) {
  const { session } = useApp();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  if (!session?.authenticated) return null;
  const title = sent ? "Bildirimin gönderildi" : "Koleksiyonda eksik, bildir";
  const form = open ? <ReportForm {...props} close={() => setOpen(false)} done={() => (setSent(true), setOpen(false))} /> : null;
  // Beside the other choices of a scan, or right in the message that AI knows the car but the catalog does not.
  if (look === "tile") return <><ScanOption icon={PackageSearch} title={title} hint="Katalogda yoksa bize gönder" disabled={sent} onPress={() => setOpen(true)} />{form}</>;
  if (look === "now") return <><Button kind="primary" icon={PackageSearch} title={sent ? title : "Hemen bildir"} disabled={sent} onPress={() => setOpen(true)} style={{ minHeight: 56 }} />{form}</>;
  return (
    <View style={{ gap: 8 }}>
      <T kind="muted">Araç katalogda hiç yoksa bize fotoğrafıyla bildirebilirsin.</T>
      <Button icon={PackageSearch} title={title} disabled={sent} onPress={() => setOpen(true)} />
      {form}
    </View>
  );
}
function ReportForm({ images = [], packaging = "Unknown", typed = "", code = "", ai, close, done }: OfferProps & { close: () => void; done: () => void }) {
  const { session, act, busy, notify } = useApp();
  const c = useColors();
  const text = typed.trim();
  const typedCode = isProductCode(text);
  const aiName = String(ai?.modelName || "").slice(0, 160);
  const [photos, setPhotos] = useState(images.slice(0, MAX_PHOTOS));
  const [name, setName] = useState(text && !typedCode ? text : aiName);
  const [sku, setSku] = useState(String((typedCode ? text : ai?.productCode || code) || "").slice(0, 40).toUpperCase());
  const [note, setNote] = useState("");
  const [review, setReview] = useState(false);
  const [share, setShare] = useState(false);
  const [picking, setPicking] = useState(false);
  const pick = async () => {
    setPicking(true);
    try {
      const photo = await pickPhoto();
      if (photo) setPhotos((old) => [...old, photo].slice(0, MAX_PHOTOS));
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setPicking(false);
    }
  };
  const send = async () => {
    const body = {
      images: photos.map(payload), packaging, modelName: name, sku, note, reviewConsent: review, shareConsent: share,
      client: Platform.OS === "ios" ? "ios" : "android", appVersion: Constants.expoConfig?.version ?? "",
    };
    if (await act(() => request("/missing-vehicles", body), "Bildirimin yönetime iletildi. Sonucu Bildirimler ekranında görürsün.")) done();
  };
  return (
    <Sheet title="Eksik Aracı Bildir" close={close}>
      {photos.length ? (
        <Row style={{ alignItems: "flex-start" }}>
          {photos.map((photo, i) => (
            <View key={i} style={{ flex: 1, alignItems: "center", gap: 4 }}>
              <Image accessibilityLabel={`Bildireceğin araç fotoğrafı ${i + 1}`} source={{ uri: photoUri(photo) }} resizeMode="contain" style={{ width: "100%", height: 140, borderRadius: radius.m, backgroundColor: c.photo }} />
              <IconButton plain icon={Trash2} size={18} label={`Fotoğraf ${i + 1} kaldır`} onPress={() => setPhotos((old) => old.filter((_, n) => n !== i))} />
            </View>
          ))}
        </Row>
      ) : null}
      {photos.length < MAX_PHOTOS ? <Button icon={ImagePlus} title={photos.length ? "Başka fotoğraf ekle" : `Aracın fotoğrafını seç (en fazla ${MAX_PHOTOS})`} loading={picking} onPress={() => void pick()} /> : null}
      <Field label="Araç adı" maxLength={160} placeholder="Örn. Fiat 500 Topolino" value={name} onChangeText={setName} hint={aiName && name === aiName ? "Adı yapay zekâ önerdi. Yanlışsa düzelt." : undefined} />
      <Field label="Ürün kodu (biliyorsan)" maxLength={40} placeholder="Örn. CFH97" autoCapitalize="characters" autoCorrect={false} value={sku} onChangeText={setSku} />
      <Field label="Not (isteğe bağlı)" multiline maxLength={1000} placeholder="Renk, seri veya başka bir ayrıntı" value={note} onChangeText={setNote} />
      <Check2 value={review} onChange={setReview} label={"Fotoğrafımı yöneticilerin incelemesine ve gerekirse Google Gemini ile değerlendirmesine izin veriyorum. Fotoğrafta kişi, plaka veya özel bilgi yok." +
        (session?.aiTrial ? " Deneme sürümünde Google'ın ücretsiz hizmeti kullanılır: Google fotoğrafı ürünlerini geliştirmek için kullanabilir ve çalışanları inceleyebilir. 18 yaşından büyüğüm." : "")} />
      <Check2 value={share} onChange={setShare} label="Fotoğraf bana ait; araç eklenirse katalogda herkese gösterilebilir. İznimi Ayarlarım ekranından geri çekebilirim." />
      {review && share ? null : <T kind="small">Göndermek için iki izni de işaretle.</T>}
      <Button kind="primary" title="Bildir" loading={busy} disabled={!photos.length || !review || !share || !(name.trim() || sku.trim())} onPress={() => void send()} />
    </Sheet>
  );
}

export function MissingScreen() {
  const { session, revision } = useApp();
  const router = useRouter();
  const [status, setStatus] = useState("Open");
  const [page, setPage] = useState(1);
  const allowed = seesMissing(session);
  const state = useResource<Data>(allowed ? "/admin/catalog/missing-vehicles?" + query({ status, page }) : null, revision);
  if (!allowed) return <Screen title="Eksik araç bildirimleri"><T>Bu alan için katalog yönetme yetkisi gerekir.</T></Screen>;
  return (
    <Screen title="Eksik araç bildirimleri">
      <Select label="Durum" options={STATES} value={status} onChange={(v) => (setStatus(v), setPage(1))} />
      <Resource state={state}>
        {(d) => (
          <>
            {!d.items?.length ? <T kind="muted">{status === "Open" ? "Bekleyen bildirim yok." : "Sonuçlanan bildirim yok."}</T> : null}
            {d.items?.map((r: Data) => (
              <Panel key={r.id}>
                {r.photo_id ? <RemoteImage path={`/admin/catalog/missing-vehicles/${r.id}/photos/${r.photo_id}`} label={`${nameOf(r)} bildirim fotoğrafı`} /> : null}
                <T kind="h3">{nameOf(r)}</T>
                <T kind="small">{details(r.reporter_name || "Adı kayıtlı değil", packagings[r.packaging], moment(r.created_at))}</T>
                {r.status !== "Open" ? <T kind="small">{details(outcomes[r.status], r.reviewer_name || "Yönetici", moment(r.reviewed_at))}</T> : null}
                <Button title={r.status === "Open" ? "İncele" : "Göster"} label={`${nameOf(r)}, ${r.status === "Open" ? "incele" : "göster"}`} onPress={() => router.push(`/admin/missing/${r.id}` as Href)} />
              </Panel>
            ))}
            <Pager page={d.page} total={Number(d.total)} size={d.pageSize} setPage={setPage} />
          </>
        )}
      </Resource>
    </Screen>
  );
}

export function MissingReport({ id }: { id: string }) {
  const { session, revision } = useApp();
  const router = useRouter();
  const allowed = seesMissing(session);
  const state = useResource<Data>(allowed ? `/admin/catalog/missing-vehicles/${encodeURIComponent(id)}` : null, revision);
  if (!allowed) return <Screen title="Eksik araç bildirimi"><T>Bu alan için katalog yönetme yetkisi gerekir.</T></Screen>;
  return (
    <Screen>
      <Resource state={state}>
        {(r) => (
          <>
            <T kind="h1">{nameOf(r)}</T>
            <Panel>
              <T kind="small">{details(r.reporter_name || "Adı kayıtlı değil", packagings[r.packaging], [clients[r.client], r.app_version].filter(Boolean).join(" "), moment(r.created_at))}</T>
              {r.note ? <T>{r.note}</T> : null}
              {r.status !== "Open" ? (
                <>
                  <T kind="strong">{outcomes[r.status]}</T>
                  <T kind="small">{details(r.reviewer_name || "Yönetici", moment(r.reviewed_at))}</T>
                  {r.reason ? <T>{r.reason}</T> : null}
                  {r.variant_id ? <Button title="Katalog kaydını aç" onPress={() => router.push(`/vehicle/${r.variant_id}`)} /> : null}
                </>
              ) : null}
            </Panel>
            {r.status === "Open" ? <Review key={r.id} report={r} /> : null}
          </>
        )}
      </Resource>
    </Screen>
  );
}
const proposed = (suggestion: Data | null): Record<string, string> =>
  Object.fromEntries(Object.entries<Data>(suggestion?.fields || {}).map(([key, f]) => [key, String(f.value)]));

function Review({ report }: { report: Data }) {
  const { session, act, busy, notify } = useApp();
  const router = useRouter();
  const id: string = report.id;
  // Starts with Gemini's saved proposal over the member's own words.
  const [values, setValues] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(EDITABLE_FIELDS.map(([, key]) => [key, ""])), title: report.model_name || "", sku: report.sku || "", ...proposed(report.suggestion),
  }));
  const [touched, setTouched] = useState<string[]>([]);
  const [suggestion, setSuggestion] = useState<Data | null>(report.suggestion);
  const [evaluating, setEvaluating] = useState(false);
  // Published photos in order; the first one is the cover.
  const [chosen, setChosen] = useState<string[]>([]);
  const [source, setSource] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [photosConfirmed, setPhotosConfirmed] = useState(false);
  const [decision, setDecision] = useState<"Approved" | "Rejected" | null>(null);
  const [match, setMatch] = useState<Data | null>(null);
  const photos: Data[] = report.photos;
  const published = chosen.filter((p) => photos.some((x) => x.id === p));
  const count = Object.keys(suggestion?.fields || {}).length;
  const change = (key: string, value: string) => {
    setValues((old) => ({ ...old, [key]: value }));
    setTouched((old) => [...old, key]);
    setConfirmed(false);
  };
  const evaluate = async () => {
    setEvaluating(true);
    const result = await act(() => request<Data>(`/admin/catalog/missing-vehicles/${id}/evaluate`, {}), "Gemini önerisi hazır. Kaydetmeden önce kontrol et.");
    setEvaluating(false);
    if (!result || result === true) return;
    setSuggestion(result);
    setConfirmed(false);
    // What the administrator typed stays; a proposal never overwrites it.
    setValues((old) => ({ ...old, ...Object.fromEntries(Object.entries(proposed(result)).filter(([key]) => !touched.includes(key))) }));
  };
  const addPhoto = async () => {
    try {
      const photo = await pickPhoto();
      if (!photo) return;
      const added = await act(() => request<Data>(`/admin/catalog/missing-vehicles/${id}/photos`, { image: payload(photo) }), "Fotoğraf eklendi.");
      if (!added || added === true) return;
      setChosen((old) => [...old, added.id]);
      setPhotosConfirmed(false);
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const choose = (list: string[]) => (setChosen(list), setPhotosConfirmed(false));
  const closeSheet = () => (setDecision(null), setMatch(null));
  const decide = async () => {
    const catalog = Object.fromEntries(EDITABLE_FIELDS.map(([, key]) => {
      const text = values[key].trim();
      return [key, text === "" ? null : key === "release_year" ? Number(text) : text];
    }));
    const body = match ? { decision: "Matched", variantId: match.variant_id, reason }
      : decision === "Approved" ? { decision, reason, catalog, sourceUrl: source.trim(), photos: published, confirmed, photosConfirmed }
      : { decision, reason };
    const message = match ? "Bildirim katalogdaki araçla eşleştirildi." : decision === "Approved" ? "Araç kataloğa eklendi." : "Bildirim reddedildi.";
    const done = await act(() => request<Data>(`/admin/catalog/missing-vehicles/${id}/review`, body, "PUT"), message);
    if (!done) return;
    closeSheet();
    const variant = done === true ? null : done.variantId;
    if (variant) router.replace(`/vehicle/${variant}`);
    else router.back();
  };
  const search = [values.title, values.sku].filter((x) => x.trim()).join(" ");
  return (
    <>
      <Panel>
        <T kind="h2">Fotoğraflar</T>
        {photos.map((p, i) => {
          const allowed = !p.from_member || report.share_consent;
          const on = published.includes(p.id);
          const cover = published[0] === p.id;
          return (
            <View key={p.id} style={{ gap: 6 }}>
              <RemoteImage path={`/admin/catalog/missing-vehicles/${id}/photos/${p.id}`} label={`Bildirim fotoğrafı ${i + 1}`} />
              <Row><T kind="small" style={{ flex: 1 }}>{p.from_member ? "Üyenin fotoğrafı" : "Yönetim ekledi"}</T>{cover ? <Badge text="Kapak" tone="accent" /> : null}</Row>
              <Check2 label={`Fotoğraf ${i + 1}: katalogda göster`} value={on} disabled={!allowed} onChange={() => choose(on ? published.filter((x) => x !== p.id) : [...published, p.id])} />
              {allowed ? null : <T kind="small">Üye yayımlama izni vermedi; yalnız incelenebilir.</T>}
              <Row wrap>
                {on && !cover ? <Button compact icon={Star} title="Kapak yap" onPress={() => choose([p.id, ...published.filter((x) => x !== p.id)])} /> : null}
                {p.from_member ? null : <Button compact kind="danger" icon={Trash2} title="Sil" label={`Fotoğraf ${i + 1} sil`} disabled={busy} onPress={() => void act(() => request(`/admin/catalog/missing-vehicles/${id}/photos/${p.id}`, undefined, "DELETE"), "Fotoğraf silindi.")} />}
              </Row>
            </View>
          );
        })}
        {photos.length < MAX_ADMIN_PHOTOS ? <Button icon={ImagePlus} title="Ek fotoğraf ekle" disabled={busy} onPress={() => void addPhoto()} /> : null}
      </Panel>
      <Panel>
        <T kind="h2">Gemini önerisi</T>
        <T kind="muted">Fotoğraflar yalnız bu düğmeye bastığında Gemini'ye gönderilir. Sonuç bir öneridir; sen onaylamadan kataloğa hiçbir şey eklenmez.{session?.aiTrial ? " Ücretsiz hizmette Google fotoğrafları ürünlerini geliştirmek için kullanabilir." : ""}</T>
        <Button kind="primary" icon={Sparkles} title={evaluating ? "Gemini değerlendiriyor…" : suggestion ? "Gemini ile yeniden değerlendir" : "Gemini ile değerlendir"} loading={evaluating} disabled={busy} onPress={() => void evaluate()} />
        {search ? <Button icon={ExternalLink} title="Google'da ara" onPress={() => void Linking.openURL("https://www.google.com/search?q=" + encodeURIComponent("Hot Wheels " + search)).catch(() => notify("Bağlantı açılamadı."))} /> : null}
        {suggestion ? (
          <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
            <T>{suggestion.isMock ? "Demo sonucu: Fotoğraf Gemini ile değerlendirilmedi." : count ? `${count} bilgi önerildi ve aşağıdaki forma yazıldı.` : "Gemini bu fotoğraflardan bilgi çıkaramadı."}</T>
            {suggestion.isMock ? null : suggestion.notes?.map((n: string, i: number) => <T key={i} kind="muted">• {n}</T>)}
          </View>
        ) : null}
      </Panel>
      <Similar title={values.title} sku={values.sku} choose={(v) => (setReason(""), setMatch(v))} />
      <Panel>
        <T kind="h2">Katalog bilgileri</T>
        <T kind="muted">Bilmediğin alanı boş bırak; katalogda “Bilinmiyor” görünür.</T>
        {EDITABLE_FIELDS.map(([label, key]) => {
          const hint = suggestion?.fields?.[key];
          const current = hint && String(hint.value) === values[key];
          return (
            <View key={key} style={{ gap: 4 }}>
              <Field label={label} maxLength={500} keyboardType={key === "release_year" ? "number-pad" : "default"} value={values[key]} onChangeText={(v) => change(key, v)}
                hint={current ? (hint.basis === "photo" ? "Fotoğrafta görüldü" : "Tahmin, kontrol et") : undefined} />
              {hint && !current ? <Button compact kind="link" title={`Gemini: ${hint.value} · Kullan`} style={{ alignSelf: "flex-start" }} onPress={() => change(key, String(hint.value))} /> : null}
            </View>
          );
        })}
        <Field label="Kaynak bağlantısı (isteğe bağlı)" placeholder="https://" keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={2000} value={source} onChangeText={setSource} />
        <Check2 label="Bilgileri kontrol ettim; bu araç katalogda yok." value={confirmed} onChange={setConfirmed} />
        {published.length
          ? <Check2 label={`Seçtiğim ${published.length} fotoğraf bu araca ait, yayımlanabilir ve kişisel bilgi içermiyor.`} value={photosConfirmed} onChange={setPhotosConfirmed} />
          : <T kind="muted">Fotoğraf seçilmedi; araç katalogda temsili görselle görünür.</T>}
        <Button kind="primary" title="Onayla ve kataloğa ekle" disabled={busy || !values.title.trim() || !confirmed || (!!published.length && !photosConfirmed)} onPress={() => (setReason(""), setDecision("Approved"))} />
        <Button kind="danger" title="Reddet" disabled={busy} onPress={() => (setReason(""), setDecision("Rejected"))} />
      </Panel>
      {decision || match ? (
        <Sheet title={match ? "Bu Araçla Eşleştir" : decision === "Approved" ? "Kataloğa Ekle" : "Bildirimi Reddet"} close={closeSheet}>
          <T kind="h3">{match ? match.catalog.title : decision === "Approved" ? values.title : nameOf(report)}</T>
          {match ? <T kind="muted">{details(match.catalog.sku, variantDetails(match.catalog))}</T> : null}
          <Field label={"Kullanıcıya açıklama" + (decision === "Rejected" ? "" : " (isteğe bağlı)")} multiline maxLength={1000} value={reason} onChangeText={setReason} />
          <Button kind={decision === "Rejected" ? "danger" : "primary"} title={match ? "Eşleştir" : decision === "Approved" ? "Kataloğa ekle" : "Bildirimi reddet"} loading={busy} disabled={decision === "Rejected" && !reason.trim()} onPress={() => void decide()} />
        </Sheet>
      ) : null}
    </>
  );
}
/** Cars already in the catalog that look like the reported one, so nothing is added twice. */
function Similar({ title, sku, choose }: { title: string; sku: string; choose: (item: Data) => void }) {
  const router = useRouter();
  const [term, setTerm] = useState((sku || title).trim());
  const state = useResource<Data>(term ? "/catalog?" + query({ q: term, pageSize: 10 }) : null);
  return (
    <Panel>
      <T kind="h2">Katalogdaki benzer kayıtlar</T>
      <Row wrap>{[...new Set([sku.trim(), title.trim()])].filter(Boolean).map((x) => <Button key={x} compact selected={term === x} title={`“${x}” ara`} onPress={() => setTerm(x)} />)}</Row>
      {!term ? <T kind="muted">Aramak için araç adı veya ürün kodu gir.</T> : (
        <Resource state={state} rows={1}>
          {(d) => d.items?.length ? d.items.map((v: Data) => (
            <Row key={v.variant_id} style={{ alignItems: "center" }}>
              <Tap label={`${v.catalog.title} detayları`} onPress={() => router.push(`/vehicle/${v.variant_id}`)} style={{ flex: 1 }}>
                <T kind="strong">{v.catalog.title}</T>
                <T kind="small">{details(v.catalog.sku, v.catalog.series_name, variantDetails(v.catalog))}</T>
              </Tap>
              <Button compact title="Bu araç" label={`${v.catalog.title}, bu araç`} onPress={() => choose(v)} />
            </Row>
          )) : <T kind="muted">“{term}” için katalogda kayıt yok.</T>}
        </Resource>
      )}
    </Panel>
  );
}
