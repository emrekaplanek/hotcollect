import { useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { query, type Row as Data } from "@/lib/api";
import { useApp, useResource } from "@/lib/state";
import { details } from "@/lib/tools";
import { Empty, Heading, Panel, T } from "@/ui/kit";
import { VehicleList } from "@/ui/list";
import { VehicleCard } from "@/ui/vehicle";

export default function SeriesDetail() {
  const { name = "", year, segment } = useLocalSearchParams<{ name?: string; year?: string; segment?: string }>();
  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource<Data>("/collection/series/vehicles?" + query({ name, year, segment, page }), revision);
  const d = state.data;
  return (
    <VehicleList state={state} page={page} setPage={setPage} size={24}
      header={
        <>
          <Heading title={name || "Seri"} subtitle={details(year, segment)} />
          {d ? (
            <Panel>
              <T kind="h2">{d.owned}/{d.total}</T>
              <T>{d.verified ? "seri varyantı koleksiyonunda" : "bilinen katalog varyantı koleksiyonunda"}</T>
              <T kind="small">Sahip oldukların en üstte.</T>
            </Panel>
          ) : null}
        </>
      }
      empty={<Empty title="Bu seri kapsamında araç bulunamadı." />}
      render={(item) => <VehicleCard item={item} collect pickList />} />
  );
}
