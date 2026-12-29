import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { payload, type Photo } from "@/lib/photo";
import { useApp, useResource } from "@/lib/state";
import { PhotoField } from "@/ui/forms";
import { Badge, Button, Check2, Field, opts, Row, Select, Sheet, T } from "@/ui/kit";

const TYPES = opts([["Update", "Koleksiyon hikâyesi"], ["Vehicle", "Yeni araç"], ["Showcase", "Garaj / liste vitrini"], ["Question", "Soru"], ["Guide", "Rehber ve deneyim"]]);
const DEFAULT_CATEGORY = "00000000-0000-0000-0000-000000000102";
export function PostComposer({ close, variant = null, space = null, list = null }: { close: () => void; variant?: string | null; space?: string | null; list?: string | null }) {
  const { act, busy, revision, session } = useApp();
  const categories = useResource<Data[]>("/community/categories", revision);
  const [form, set] = useState({ postType: variant ? "Vehicle" : space || list ? "Showcase" : "Update", title: "", body: "", category: "", photoConsent: false });
  const [image, setImage] = useState<Photo | null>(null);
  const change = (patch: Partial<typeof form>) => set((old) => ({ ...old, ...patch }));
  const available = (categories.data ?? []).filter((c) => !c.archived && (!c.admin_only || session?.admin));
  return (
    <Sheet title="Toplulukta paylaş" close={close}>
      <Select label="Paylaşım türü" options={TYPES} value={form.postType} onChange={(postType) => change({ postType })} />
      <Field label="Başlık" maxLength={120} value={form.title} onChangeText={(title) => change({ title })} />
      <Field label="Ne paylaşmak istersin?" multiline maxLength={3000} value={form.body} onChangeText={(body) => change({ body })} />
      <Select label="Kategori" options={[{ value: "", label: "Koleksiyon Vitrini" }, ...available.map((c) => ({ value: c.id, label: c.name }))]} value={form.category} onChange={(category) => change({ category })} />
      {variant || space || list ? <Badge tone="accent" text={`Seçtiğin ${variant ? "araç" : space ? "garaj" : "liste"} bu paylaşıma bağlanacak.`} /> : null}
      <PhotoField image={image} label="Fotoğraf ekle (isteğe bağlı)" onChange={(p) => (setImage(p), change({ photoConsent: false }))} />
      {image ? (
        <>
          <Button title="Fotoğrafı kaldır" onPress={() => (setImage(null), change({ photoConsent: false }))} />
          <Check2 label="Bu fotoğrafı paylaşma hakkım var ve toplulukta yayımlanmasına izin veriyorum." value={form.photoConsent} onChange={(photoConsent) => change({ photoConsent })} />
        </>
      ) : null}
      <T kind="small">{image ? "Fotoğraflı paylaşımlar fotoğraf incelendikten sonra yayımlanır." : "Paylaşımın hemen yayımlanır."} Uygunsuz ifadeler otomatik engellenir. Özel notların ve alış bilgilerin eklenmez.</T>
      <Row>
        <Button title="Vazgeç" onPress={close} style={{ flex: 1 }} />
        <Button kind="primary" title={image ? "Gönder" : "Paylaş"} loading={busy} disabled={!form.title.trim() || !form.body.trim() || (!!image && !form.photoConsent)} style={{ flex: 1 }} onPress={async () => {
          const body = { kind: "Topic", ...form, category: form.category || DEFAULT_CATEGORY, variant, space, list, image: image && payload(image) };
          if (await act(() => request("/community/content", body), image ? "Paylaşımın gönderildi; fotoğraf incelendikten sonra yayımlanacak." : "Paylaşımın yayımlandı.")) close();
        }} />
      </Row>
    </Sheet>
  );
}
