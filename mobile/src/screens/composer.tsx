import { ui as _ui, t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { payload, type Photo } from "@/lib/photo";
import { useApp, useResource } from "@/lib/state";
import { PhotoField } from "@/ui/forms";
import { Badge, Button, Check2, Field, opts, Row, Select, Sheet, T } from "@/ui/kit";
import { RulesAcceptance, useRules } from "./rules";

const TYPES = opts([["Update", "Koleksiyon hikâyesi"], ["Vehicle", "Yeni araç"], ["Showcase", "Garaj / liste vitrini"], ["Question", "Soru"], ["Guide", "Rehber ve deneyim"]]);
const DEFAULT_CATEGORY = "00000000-0000-0000-0000-000000000102";
export function PostComposer({ close, variant = null, space = null, list = null }: { close: () => void; variant?: string | null; space?: string | null; list?: string | null }) {
  useHCTranslation(["common","composer"]);

  const { act, busy, revision, session } = useApp();
  const categories = useResource<Data[]>("/community/categories", revision);
  const [form, set] = useState({ postType: variant ? "Vehicle" : space || list ? "Showcase" : "Update", title: "", body: "", category: "", photoConsent: false });
  const rules = useRules();
  const [image, setImage] = useState<Photo | null>(null);
  const change = (patch: Partial<typeof form>) => set((old) => ({ ...old, ...patch }));
  const available = (categories.data ?? []).filter((c) => !c.archived && (!c.admin_only || session?.admin));
  return (
    <Sheet title={_t("m_54a3c9c4")} close={close}>
      <Select label={_t("m_91ed7ef9")} options={TYPES} value={form.postType} onChange={(postType) => change({ postType })} />
      <Field label={_t("m_cf304c33")} maxLength={120} value={form.title} onChangeText={(title) => change({ title })} />
      <Field label={_t("m_d70e54b9")} multiline maxLength={3000} value={form.body} onChangeText={(body) => change({ body })} />
      <Select label={_t("m_81ea5329")} options={[{ value: "", label: _t("m_894321fa") }, ...available.map((c) => ({ value: c.id, label: c.name }))]} value={form.category} onChange={(category) => change({ category })} />
      {variant || space || list ? <Badge tone="accent" text={_t("m_01b4b74e", {p0: _ui(variant ? "araç" : space ? "garaj" : "liste")})} /> : null}
      <PhotoField image={image} label={_t("m_3da03545")} onChange={(p) => (setImage(p), change({ photoConsent: false }))} />
      {image ? (
        <>
          <Button title={_t("m_40e523b3")} onPress={() => (setImage(null), change({ photoConsent: false }))} />
          <Check2 label={_t("m_605c3d94")} value={form.photoConsent} onChange={(photoConsent) => change({ photoConsent })} />
        </>
      ) : null}
      <T kind="small">{image ? _t("m_3dba82a2") : _t("m_1a66d1fa")}{" "}{_t("m_efdf079c")}</T>
      <RulesAcceptance rules={rules} />
      <Row>
        <Button title={_t("m_5ad62e9f")} onPress={close} style={{ flex: 1 }} />
        <Button kind="primary" title={image ? _t("m_5228efad") : _t("m_e5aada5f")} loading={busy} disabled={!rules.accepted || !form.title.trim() || !form.body.trim() || (!!image && !form.photoConsent)} style={{ flex: 1 }} onPress={async () => {
          const body = { kind: "Topic", ...form, category: form.category || DEFAULT_CATEGORY, variant, space, list, image: image && payload(image), rulesAccepted: rules.accepted };
          if (await act(() => request("/community/content", body), image ? _t("m_98826bab") : _t("m_e742cd0f"))) close();
        }} />
      </Row>
    </Sheet>
  );
}
