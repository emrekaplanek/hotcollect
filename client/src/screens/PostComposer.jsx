import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request, readImage, imageUrl } from "../lib";
import { RulesAcceptance, useRules } from "./RulesAcceptance";
export default function PostComposer({
  close,
  variant = null,
  space = null,
  list = null,
}) {
  useHCTranslation(["common","postcomposer"]);

  const { act, busy, revision, session } = useApp();
  const categories = useResource("/community/categories", revision);
  const [form, set] = useState({
    kind: "Topic",
    postType: variant ? "Vehicle" : space || list ? "Showcase" : "Update",
    title: "",
    body: "",
    category: "",
    variant,
    space,
    list,
    photoConsent: false,
  });
  const rules = useRules();
  const [image, setImage] = useState(null),
    [error, setError] = useState("");
  return (
    <Modal title={_t("m_54a3c9c4")} close={close}>
      <form
        className="community-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await act(
              () =>
                request("/community/content", {
                  ...form,
                  category:
                    form.category || "00000000-0000-0000-0000-000000000102",
                  image,
                  rulesAccepted: rules.accepted,
                }),
              image
                ? _t("m_98826bab")
                : _t("m_e742cd0f"),
            )
          )
            close();
        }}
      >
        <label>{_t("m_91ed7ef9")}<select
            value={form.postType}
            onChange={(e) => set({ ...form, postType: e.target.value })}
          >
            <option value="Update">{_t("m_a5645817")}</option>
            <option value="Vehicle">{_t("m_9bec2ec9")}</option>
            <option value="Showcase">{_t("m_a6a83197")}</option>
            <option value="Question">{_t("m_8359a65e")}</option>
            <option value="Guide">{_t("m_ba3cf2fd")}</option>
          </select>
        </label>
        <label>{_t("m_cf304c33")}<input
            required
            maxLength={120}
            value={form.title}
            onChange={(e) => set({ ...form, title: e.target.value })}
          />
        </label>
        <label>{_t("m_d70e54b9")}<textarea
            required
            maxLength={3000}
            rows={4}
            value={form.body}
            onChange={(e) => set({ ...form, body: e.target.value })}
          />
        </label>
        <Resource state={categories}>
          {(d) => (
            <label>{_t("m_81ea5329")}<select
                value={form.category}
                onChange={(e) => set({ ...form, category: e.target.value })}
              >
                <option value="">{_t("m_894321fa")}</option>
                {d
                  .filter(
                    (c) => !c.archived && (!c.admin_only || session.admin),
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </Resource>
        {(variant || space || list) && (
          <p className="status-badge">{_t("m_6cf52239")}{" "}{variant ? _t("m_0906d412") : space ? "garaj" : "liste"}{" "}{_t("m_c6797c5a")}</p>
        )}
        <label>{_t("m_3da03545")}<input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              try {
                setError("");
                setImage(await readImage(e.target.files?.[0]));
                set({ ...form, photoConsent: false });
              } catch (err) {
                setError(err.message);
              }
            }}
          />
        </label>
        {image && (
          <>
            <img
              className="social-upload-preview"
              src={imageUrl(image)}
              alt={_t("m_e6f94b08")}
            />
            <button
              type="button"
              onClick={() => {
                setImage(null);
                set({ ...form, photoConsent: false });
              }}
            >{_t("m_40e523b3")}</button>
            <label className="check">
              <input
                type="checkbox"
                required
                checked={form.photoConsent}
                onChange={(e) =>
                  set({ ...form, photoConsent: e.target.checked })
                }
              />{_t("m_605c3d94")}</label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <small>
          {image
            ? _t("m_3dba82a2")
            : _t("m_1a66d1fa")}{" "}{_t("m_efdf079c")}</small>
        <RulesAcceptance rules={rules} />
        <div className="actions">
          <button type="button" onClick={close}>{_t("m_5ad62e9f")}</button>
          <button
            className="primary"
            disabled={busy || !rules.accepted || (!!image && !form.photoConsent)}
          >
            {image ? _t("m_5228efad") : _t("m_e5aada5f")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
