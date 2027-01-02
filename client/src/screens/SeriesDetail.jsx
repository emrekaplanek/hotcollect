import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import { VehicleCard, Pager } from "../components";
import { openFromSeries } from "./SeriesRelated";
export default function SeriesDetail() {
  useHCTranslation(["common","seriesdetail"]);

  const { revision, open, collect, chooseList } = useApp();
  const scope = new URLSearchParams(location.hash.split("?")[1] || "");
  const requestedPage = Number(scope.get("page") || 1);
  const [page, setPage] = useState(Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 100000 ? requestedPage : 1);
  const query = new URLSearchParams({
    name: scope.get("name") || "",
    ...(scope.has("year") ? { year: scope.get("year") } : {}),
    ...(scope.has("segment") ? { segment: scope.get("segment") } : {}),
    page,
  });
  const state = useResource("/collection/series/vehicles?" + query, revision);
  return (
    <>
      <a className="button back-link" href="#collection?view=series">
        <ArrowLeft size={18} />{_t("m_a5655318")}</a>
      <div className="page-heading">
        <div>
          <h1>{scope.get("name") || _t("m_fdac3b34")}</h1>
          <p>
            {[scope.get("year"), scope.get("segment")]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <Resource state={state}>
        {(d) => (
          <>
            <div className="series-detail-summary">
              <strong>
                {d.owned}/{d.total}
              </strong>
              <span>
                {d.verified
                  ? _t("m_bfedae50")
                  : _t("m_eeab312b")}
              </span>
              <small>{_t("m_4e9f8f9a")}</small>
            </div>
            <div className="vehicle-grid">
              {d.items.map((item) => (
                <VehicleCard
                  key={item.variant_id}
                  item={item}
                  open={item => { const back = new URLSearchParams(scope); back.set("page", String(page)); openFromSeries(item, "#series?" + back, open); }}
                  collect={collect}
                  pickList={chooseList}
                />
              ))}
            </div>
            {!d.items.length && <p>{_t("m_c5b7c44b")}</p>}
            <Pager page={page} total={d.total} size={24} setPage={setPage} />
          </>
        )}
      </Resource>
    </>
  );
}
