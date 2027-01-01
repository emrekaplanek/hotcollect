import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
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
import {VehicleGallery} from "@/ui/vehicle-gallery";
import { VehicleImage, RemoteImage } from "@/ui/vehicle";

const MAX_PHOTOS = 3;
const MAX_ADMIN_PHOTOS = 8;
const packagings: Record<string, string> = { Carded: "Kartonetli", Loose: "Kartonetsiz" };
const clients: Record<string, string> = { web: "Web", ios: "iOS", android: "Android" };
const outcomes: Record<string, string> = { Open: "İnceleme bekliyor", Approved: "Kataloğa eklendi", Matched: "Katalogdaki araçla eşleştirildi", Rejected: "Reddedildi" };
const STATES = opts([["Open", "Bekleyen"], ["Closed", "Sonuçlanan"]]);
const nameOf = (r: Data) => details(r.model_name, r.sku) || _t("m_9c1a70da");
/** The backend decides too: these reports need the Admin role and the catalog permission. */
export const seesMissing = (session: Session | null) => !!session?.admin && can(session, "CatalogManage");

type OfferProps = { images?: Photo[]; packaging?: "Carded" | "Loose" | "Unknown"; typed?: string; code?: string; ai?: Data | null; look?: "tile" | "now" };
/** "This car is missing from the catalog": photos and a name go to the admin panel. Nothing is asked from Gemini here.
 *  `ai` is what the member's own AI scan already read; every value stays editable. */
export function MissingVehicle({ look, ...props }: OfferProps) {
  useHCTranslation(["common","missing"]);

  const { session } = useApp();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  if (!session?.authenticated) return null;
  const title = sent ? _t("m_2ac4d528") : _t("m_c1be8639");
  const form = open ? <ReportForm {...props} close={() => setOpen(false)} done={() => (setSent(true), setOpen(false))} /> : null;
  // Beside the other choices of a scan, or right in the message that AI knows the car but the catalog does not.
  if (look === "tile") return <><ScanOption icon={PackageSearch} title={title} hint={_t("m_ecc81b32")} disabled={sent} onPress={() => setOpen(true)} />{form}</>;
  if (look === "now") return <><Button kind="primary" icon={PackageSearch} title={sent ? title : _t("m_82cabdc4")} disabled={sent} onPress={() => setOpen(true)} style={{ minHeight: 56 }} />{form}</>;
  return (
    <View style={{ gap: 8 }}>
      <T kind="muted">{_t("m_57558835")}</T>
      <Button icon={PackageSearch} title={title} disabled={sent} onPress={() => setOpen(true)} />
      {form}
    </View>
  );
}
function ReportForm({ images = [], packaging = "Unknown", typed = "", code = "", ai, close, done }: OfferProps & { close: () => void; done: () => void }) {
  useHCTranslation(["common","missing"]);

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
    if (await act(() => request("/missing-vehicles", body), _t("m_be985f06"))) done();
  };
  return (
    <Sheet title={_t("m_be1a395e")} close={close}>
      {photos.length ? (
        <Row style={{ alignItems: "flex-start" }}>
          {photos.map((photo, i) => (
            <View key={i} style={{ flex: 1, alignItems: "center", gap: 4 }}>
              <Image accessibilityLabel={_t("m_904bc548", {p0: i + 1})} source={{ uri: photoUri(photo) }} resizeMode="contain" style={{ width: "100%", height: 140, borderRadius: radius.m, backgroundColor: c.photo }} />
              <IconButton plain icon={Trash2} size={18} label={_t("m_73dc981a", {p0: i + 1})} onPress={() => setPhotos((old) => old.filter((_, n) => n !== i))} />
            </View>
          ))}
        </Row>
      ) : null}
      {photos.length < MAX_PHOTOS ? <Button icon={ImagePlus} title={photos.length ? _t("m_185da2aa") : _t("m_00c905d0", {p0: MAX_PHOTOS})} loading={picking} onPress={() => void pick()} /> : null}
      <Field label={_t("m_7d045f16")} maxLength={160} placeholder={_t("m_ce8897c8")} value={name} onChangeText={setName} hint={aiName && name === aiName ? _t("m_dcaf84f8") : undefined} />
      <Field label={_t("m_3a0eb76f")} maxLength={40} placeholder={_t("m_2abbc97e")} autoCapitalize="characters" autoCorrect={false} value={sku} onChangeText={setSku} />
      <Field label={_t("m_4b51c6bb")} multiline maxLength={1000} placeholder={_t("m_71c6a34e")} value={note} onChangeText={setNote} />
      <Check2 value={review} onChange={setReview} label={_t("m_a8ffc98a", {p0: session?.aiTrial ? " " + _t("m_5e57c599") : ""})} />
      <Check2 value={share} onChange={setShare} label={_t("m_cae1c208")} />
      {review && share ? null : <T kind="small">{_t("m_3b0848a0")}</T>}
      <Button kind="primary" title={_t("m_fd74dfaf")} loading={busy} disabled={!photos.length || !review || !share || !(name.trim() || sku.trim())} onPress={() => void send()} />
    </Sheet>
  );
}

export function MissingScreen() {
  useHCTranslation(["common","missing"]);

  const { session, revision } = useApp();
  const router = useRouter();
  const [status, setStatus] = useState("Open");
  const [page, setPage] = useState(1);
  const allowed = seesMissing(session);
  const state = useResource<Data>(allowed ? "/admin/catalog/missing-vehicles?" + query({ status, page }) : null, revision);
  if (!allowed) return <Screen title={_t("m_76fa4895")}><T>{_t("m_c863fd3d")}</T></Screen>;
  return (
    <Screen title={_t("m_76fa4895")}>
      <Select label={_t("m_27c7e486")} options={STATES} value={status} onChange={(v) => (setStatus(v), setPage(1))} />
      <Resource state={state}>
        {(d) => (
          <>
            {!d.items?.length ? <T kind="muted">{status === "Open" ? _t("m_27e60553") : _t("m_5d5fe208")}</T> : null}
            {d.items?.map((r: Data) => (
              <Panel key={r.id}>
                {r.photo_id ? <RemoteImage path={`/admin/catalog/missing-vehicles/${r.id}/photos/${r.photo_id}`} label={_t("m_7f3ff4f8", {p0: nameOf(r)})} /> : null}
                <T kind="h3">{nameOf(r)}</T>
                <T kind="small">{details(r.reporter_name || _t("m_e2fd264f"), packagings[r.packaging], moment(r.created_at))}</T>
                {r.status !== "Open" ? <T kind="small">{details(_ui(outcomes[r.status]), r.reviewer_name || _t("m_36211850"), moment(r.reviewed_at))}</T> : null}
                <Button title={r.status === "Open" ? _t("m_e78a3414") : _t("m_d038116c")} label={_t("m_37859f2a", {p0: nameOf(r), p1: r.status === "Open" ? "incele" : _t("m_316ac74c")})} onPress={() => router.push(`/admin/missing/${r.id}` as Href)} />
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
  useHCTranslation(["common","missing"]);

  const { session, revision } = useApp();
  const router = useRouter();
  const allowed = seesMissing(session);
  const state = useResource<Data>(allowed ? `/admin/catalog/missing-vehicles/${encodeURIComponent(id)}` : null, revision);
  if (!allowed) return <Screen title={_t("m_89a55a8e")}><T>{_t("m_c863fd3d")}</T></Screen>;
  return (
    <Screen>
      <Resource state={state}>
        {(r) => (
          <>
            <T kind="h1">{nameOf(r)}</T>
            <Panel>
              <T kind="small">{details(r.reporter_name || _t("m_e2fd264f"), packagings[r.packaging], [clients[r.client], r.app_version].filter(Boolean).join(" "), moment(r.created_at))}</T>
              {r.note ? <T>{r.note}</T> : null}
              {r.status !== "Open" ? (
                <>
                  <T kind="strong">{_ui(outcomes[r.status])}</T>
                  <T kind="small">{details(r.reviewer_name || _t("m_36211850"), moment(r.reviewed_at))}</T>
                  {r.reason ? <T>{r.reason}</T> : null}
                  {r.variant_id ? <Button title={_t("m_a6491e7f")} onPress={() => router.push(`/vehicle/${r.variant_id}`)} /> : null}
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
  useHCTranslation(["common","missing"]);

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
    const result = await act(() => request<Data>(`/admin/catalog/missing-vehicles/${id}/evaluate`, {}), _t("m_d0f01b55"));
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
      const added = await act(() => request<Data>(`/admin/catalog/missing-vehicles/${id}/photos`, { image: payload(photo) }), _t("m_bee00a45"));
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
    const message = match ? _t("m_1734ec72") : decision === "Approved" ? _t("m_a241a9ea") : _t("m_1e489645");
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
        <T kind="h2">{_t("m_676d4940")}</T>
        {photos.map((p, i) => {
          const allowed = !p.from_member || report.share_consent;
          const on = published.includes(p.id);
          const cover = published[0] === p.id;
          return (
            <View key={p.id} style={{ gap: 6 }}>
              <RemoteImage path={`/admin/catalog/missing-vehicles/${id}/photos/${p.id}`} label={_t("m_c660744e", {p0: i + 1})} />
              <Row><T kind="small" style={{ flex: 1 }}>{p.from_member ? _t("m_19fccd05") : _t("m_99fdef4d")}</T>{cover ? <Badge text={_t("m_81e0baa7")} tone="accent" /> : null}</Row>
              <Check2 label={_t("m_09aa74d8", {p0: i + 1})} value={on} disabled={!allowed} onChange={() => choose(on ? published.filter((x) => x !== p.id) : [...published, p.id])} />
              {allowed ? null : <T kind="small">{_t("m_11034f12")}</T>}
              <Row wrap>
                {on && !cover ? <Button compact icon={Star} title={_t("m_4096a22d")} onPress={() => choose([p.id, ...published.filter((x) => x !== p.id)])} /> : null}
                {p.from_member ? null : <Button compact kind="danger" icon={Trash2} title={_t("m_40bc51c7")} label={_t("m_af9ca493", {p0: i + 1})} disabled={busy} onPress={() => void act(() => request(`/admin/catalog/missing-vehicles/${id}/photos/${p.id}`, undefined, "DELETE"), _t("m_f4bd0e61"))} />}
              </Row>
            </View>
          );
        })}
        {photos.length < MAX_ADMIN_PHOTOS ? <Button icon={ImagePlus} title={_t("m_a639437e")} disabled={busy} onPress={() => void addPhoto()} /> : null}
      </Panel>
      <Panel>
        <T kind="h2">{_t("m_a439ba90")}</T>
        <T kind="muted">{_t("m_f0f2622e")}{session?.aiTrial ? " " + _t("m_363bde3a") : ""}</T>
        <Button kind="primary" icon={Sparkles} title={evaluating ? _t("m_8cc87ffa") : suggestion ? _t("m_33b125d5") : _t("m_e25e6adf")} loading={evaluating} disabled={busy} onPress={() => void evaluate()} />
        {search ? <Button icon={ExternalLink} title={_t("m_bc0a9592")} onPress={() => void Linking.openURL("https://www.google.com/search?q=" + encodeURIComponent("Hot Wheels " + search)).catch(() => notify(_t("m_0391788c")))} /> : null}
        {suggestion ? (
          <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
            <T>{suggestion.isMock ? _t("m_5a612893") : count ? _t("m_f269315f", {p0: count}) : _t("m_fba22dba")}</T>
            {suggestion.isMock ? null : suggestion.notes?.map((n: string, i: number) => <T key={i} kind="muted">• {n}</T>)}
          </View>
        ) : null}
      </Panel>
      <Similar title={values.title} sku={values.sku} choose={(v) => (setReason(""), setMatch(v))} />
      <Panel>
        <T kind="h2">{_t("m_fe0a1181")}</T>
        <T kind="muted">{_t("m_a569bcc2")}</T>
        {EDITABLE_FIELDS.map(([label, key]) => {
          const hint = suggestion?.fields?.[key];
          const current = hint && String(hint.value) === values[key];
          return (
            <View key={key} style={{ gap: 4 }}>
              <Field label={_ui(label)} maxLength={500} keyboardType={key === "release_year" ? "number-pad" : "default"} value={values[key]} onChangeText={(v) => change(key, v)}
                hint={current ? (hint.basis === "photo" ? _t("m_095cb5a7") : _t("m_cd11b314")) : undefined} />
              {hint && !current ? <Button compact kind="link" title={_t("m_8e2f6090", {p0: hint.value})} style={{ alignSelf: "flex-start" }} onPress={() => change(key, String(hint.value))} /> : null}
            </View>
          );
        })}
        <Field label={_t("m_645ee2fd")} placeholder={_t("m_7ca7277e")} keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={2000} value={source} onChangeText={setSource} />
        <Check2 label={_t("m_2021c774")} value={confirmed} onChange={setConfirmed} />
        {published.length
          ? <Check2 label={_t("m_10e9c8d5", {p0: published.length})} value={photosConfirmed} onChange={setPhotosConfirmed} />
          : <T kind="muted">{_t("m_4abbc820")}</T>}
        <Button kind="primary" title={_t("m_e7f9555b")} disabled={busy || !values.title.trim() || !confirmed || (!!published.length && !photosConfirmed)} onPress={() => (setReason(""), setDecision("Approved"))} />
        <Button kind="danger" title={_t("m_03619c19")} disabled={busy} onPress={() => (setReason(""), setDecision("Rejected"))} />
      </Panel>
      {decision || match ? (
        <Sheet title={match ? _t("m_8942cc97") : decision === "Approved" ? _t("m_f1d4930a") : _t("m_f49f6a6c")} close={closeSheet}>
          <T kind="h3">{match ? match.catalog.title : decision === "Approved" ? values.title : nameOf(report)}</T>
          {match ? <T kind="muted">{details(match.catalog.sku, variantDetails(match.catalog))}</T> : null}
          <Field label={_t("m_9fe4b034", {p0: decision === "Rejected" ? "" : " " + _t("m_4edd86b4")})} multiline maxLength={1000} value={reason} onChangeText={setReason} />
          <Button kind={decision === "Rejected" ? "danger" : "primary"} title={match ? _t("m_e2c6f696") : decision === "Approved" ? _t("m_8af4fbea") : _t("m_66f1f58c")} loading={busy} disabled={decision === "Rejected" && !reason.trim()} onPress={() => void decide()} />
        </Sheet>
      ) : null}
    </>
  );
}
/** Cars already in the catalog that look like the reported one, so nothing is added twice. */
function Similar({ title, sku, choose }: { title: string; sku: string; choose: (item: Data) => void }) {
  useHCTranslation(["common","missing"]);

  const router = useRouter();
  const [preview,setPreview]=useState<Data|null>(null);
  const photos=useResource<Data>(preview ? "/catalog/"+preview.variant_id : null);
  const [term, setTerm] = useState((sku || title).trim());
  const state = useResource<Data>(term ? "/catalog?" + query({ q: term, pageSize: 10 }) : null);
  return (
    <Panel>
      <T kind="h2">{_t("m_0adc333c")}</T>
      <Row wrap>{[...new Set([sku.trim(), title.trim()])].filter(Boolean).map((x) => <Button key={x} compact selected={term === x} title={_t("m_dee0d8c4", {p0: x})} onPress={() => setTerm(x)} />)}</Row>
      {!term ? <T kind="muted">{_t("m_bf0e6d1c")}</T> : (
        <Resource state={state} rows={1}>
          {(d) => d.items?.length ? d.items.map((v: Data) => (
            <Row key={v.variant_id} style={{ alignItems: "center" }}>
              <Tap label={_t("feedback.viewPhotos",{name:v.catalog.title})} onPress={()=>setPreview(v)} style={{width:72,height:64}}><VehicleImage item={v} style={{width:72,height:64,borderRadius:radius.s}}/></Tap>
              <Tap label={_t("m_e13827ac", {p0: v.catalog.title})} onPress={() => router.push(`/vehicle/${v.variant_id}`)} style={{ flex: 1 }}>
                <T kind="strong">{v.catalog.title}</T>
                <T kind="small">{details(v.catalog.sku, v.catalog.series_name, variantDetails(v.catalog))}</T>
              </Tap>
              <Button compact title={_t("m_f45a2573")} label={_t("m_4f4e5bbf", {p0: v.catalog.title})} onPress={() => choose(v)} />
            </Row>
          )) : <T kind="muted">{_t("m_8a9d8460", {p0: term})}</T>}
        </Resource>
      )}
      {preview?<Sheet title={preview.catalog.title} close={()=>setPreview(null)}><Resource state={photos}>{item=><VehicleGallery item={item}/>}</Resource></Sheet>:null}
    </Panel>
  );
}
