import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { query, type Row as Data } from "@/lib/api";
import { useApp, useResource } from "@/lib/state";
import { details } from "@/lib/tools";
import { Empty, Heading, Panel, T } from "@/ui/kit";
import { VehicleList } from "@/ui/list";
import { VehicleCard } from "@/ui/vehicle";

export default function SeriesDetail() {
  useHCTranslation(["common"]);

  const { name = "", year, segment } = useLocalSearchParams<{ name?: string; year?: string; segment?: string }>();
  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource<Data>("/collection/series/vehicles?" + query({ name, year, segment, page }), revision);
  const d = state.data;
  return (
    <VehicleList state={state} page={page} setPage={setPage} size={24}
      header={
        <>
          <Heading title={name || _t("m_fdac3b34")} subtitle={details(year, segment)} />
          {d ? (
            <Panel>
              <T kind="h2">{d.owned}/{d.total}</T>
              <T>{d.verified ? _t("m_bfedae50") : _t("m_eeab312b")}</T>
              <T kind="small">{_t("m_4e9f8f9a")}</T>
            </Panel>
          ) : null}
        </>
      }
      empty={<Empty title={_t("m_c5b7c44b")} />}
      render={(item) => <VehicleCard item={item} collect pickList />} />
  );
}
