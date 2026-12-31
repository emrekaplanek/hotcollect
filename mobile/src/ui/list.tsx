import React, { useCallback, useEffect, useRef } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Row as Data } from "@/lib/api";
import { type ResourceState, useApp, useColors } from "@/lib/state";
import { usePreference } from "@/lib/storage";
import { PAGE_SIZES } from "@/lib/tools";
import { ErrorBox, MAX_WIDTH, Pager, Skeleton, useColumns, useRefresher } from "./kit";

export function usePageSize(): [number, (n: number) => void, boolean] {
  const [size, setSize, ready] = usePreference("hotcollect-page-size", PAGE_SIZES[0]);
  return [PAGE_SIZES.includes(size) ? size : PAGE_SIZES[0], setSize, ready];
}
/** Virtualized vehicle grid with a header, page controls and pull to refresh. */
export function VehicleList({ state, header, footer, empty, render, page, setPage, size, setSize, single, between, id = (i) => i.variant_id }: {
  /** Shown under the vehicles, above the page controls. */
  footer?: React.ReactNode;
  /** Shown once between two rows, after the 12th vehicle, when more vehicles follow. Must keep its identity between renders. */
  between?: React.ReactNode;
  state: ResourceState<Data>; header: React.ReactElement; empty: React.ReactElement; render: (item: Data) => React.ReactElement; page: number; setPage: (n: number) => void; size: number; setSize?: (n: number) => void; single?: boolean; id?: (item: Data) => string;
}) {
  const c = useColors();
  const { refresh, comparisonIds } = useApp();
  const insets = useSafeAreaInsets();
  const refresher = useRefresher();
  const wide = useColumns();
  const columns = single ? 1 : wide;
  const list = useRef<FlatList<Data | null>>(null);
  const items: Data[] = state.data?.items ?? [];
  // Empty cells keep the last row at the same card width.
  const cells: (Data | null)[] = columns > 1 ? [...items, ...Array(items.length ? (columns - (items.length % columns)) % columns : 0).fill(null)] : items;
  const twelfth = items.length > BETWEEN ? items[BETWEEN - 1] : null;
  const Separator = useCallback(({ leadingItem }: { leadingItem?: Data | Data[] }) => (
    between && twelfth && (Array.isArray(leadingItem) ? leadingItem.includes(twelfth) : leadingItem === twelfth) ? <View style={{ paddingVertical: 12 }}>{between}</View> : <Gap />
  ), [between, twelfth]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [page]);
  return (
    <FlatList
      ref={list} key={columns} data={cells} numColumns={columns} refreshControl={refresher} style={{ backgroundColor: c.bg }}
      keyExtractor={(item, i) => (item ? id(item) : `empty-${i}`)} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7} removeClippedSubviews
      columnWrapperStyle={columns > 1 ? { gap: 12 } : undefined} ItemSeparatorComponent={Separator}
      contentContainerStyle={{ padding: 16, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingBottom: 28 + (comparisonIds.length ? 76 : 0), width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" }}
      ListHeaderComponent={<View style={{ gap: 14, paddingBottom: 14 }}>{header}{state.error ? <ErrorBox text={state.error} retry={refresh} /> : null}</View>}
      ListEmptyComponent={state.data ? empty : state.error ? null : <Skeleton rows={4} />}
      ListFooterComponent={<View style={{ gap: 14 }}>{items.length ? footer : null}<Pager page={page} total={state.data?.total ?? 0} size={size} setPage={setPage} setSize={setSize} /></View>}
      renderItem={({ item }) => <View style={{ flex: 1 }}>{item ? render(item) : null}</View>}
    />
  );
}
const BETWEEN = 12;
const Gap = () => <View style={{ height: 12 }} />;
