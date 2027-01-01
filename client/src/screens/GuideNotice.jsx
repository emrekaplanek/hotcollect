import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useState } from "react";
import { BookOpen, X } from "lucide-react";
import { request } from "../lib";
import "./guide-notice.css";
// Offered once per account: the server remembers it as soon as it is on screen.
export default function GuideNotice({ unseen, page }) {
  useHCTranslation(["common","gettingstarted"]);

  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!unseen) return;
    setOpen(true);
    // If this fails the notice simply comes back at the next visit.
    request("/community/mine/guide-seen", {}, "PUT").catch(() => {});
  }, [unseen]);
  useEffect(() => {
    if (page === "help") setOpen(false);
  }, [page]);
  if (!open) return null;
  return (
    <div className="guide-notice" role="status">
      <a href="#help" onClick={() => setOpen(false)}>
        <BookOpen size={22} aria-hidden="true" />
        <span>
          <strong>{_t("guide.noticeTitle")}</strong>
          <span>{_t("guide.noticeText")}</span>
        </span>
      </a>
      <button
        className="icon-button"
        onClick={() => setOpen(false)}
        aria-label={_t("m_90ff9319")}
      >
        <X size={18} />
      </button>
    </div>
  );
}
