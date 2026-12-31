import { t as _t } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Car, Plus, Share2 } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { query, request, type Row as Data } from "@/lib/api";
import { isId } from "@/lib/links";
import { useApp, useResource } from "@/lib/state";
import { PostComposer } from "@/screens/composer";
import { ProfileScreen } from "@/screens/profile";
import { shareLink } from "@/screens/share";
import { profileRoute, PublicCars, SharedListCard } from "@/screens/social";
import { CollectionPicker } from "@/ui/forms";
import { Button, Empty, Panel, Resource, Row, Screen, SearchBox, Steps, T } from "@/ui/kit";

/** A UUID is a garage; an older address with a name opens the profile it belonged to. */
export default function Garage() {
  useHCTranslation(["common"]);

  const { id } = useLocalSearchParams<{ id: string }>();
  return isId(id) ? <Space key={id} id={id} /> : <ProfileScreen path={`/community/address/garaj/${encodeURIComponent(id)}`} />;
}
function Space({ id }: { id: string }) {
  useHCTranslation(["common"]);

  const { revision, act } = useApp();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [sheet, setSheet] = useState<"" | "pick" | "share">("");
  useEffect(() => {
    if (q === term) return;
    const timer = setTimeout(() => (setTerm(q), setPage(1)), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const state = useResource<Data>(`/community/spaces/${id}`, revision);
  const vehicles = useResource<Data>(`/community/spaces/${id}/vehicles?` + query({ page, q: term }), revision);
  return (
    <Screen>
      <Resource state={state}>
        {(g) => (
          <>
            <Stack.Screen options={{ title: g.name }} />
            <Panel>
              <T kind="eyebrow">{_t("m_088d191e")}</T>
              <T kind="h1">{g.name}</T>
              {g.description ? <T>{g.description}</T> : null}
              <Button kind="link" title={_t("m_42d6e4b6", {p0: g.username})} onPress={() => router.push(profileRoute(g.username))} style={{ alignSelf: "flex-start" }} />
              <Row wrap>
                {g.owned ? <Button compact icon={Plus} title={_t("m_d1ed73b7")} onPress={() => setSheet("pick")} /> : null}
                {g.owned ? <Button compact title={_t("m_54a3c9c4")} onPress={() => setSheet("share")} /> : null}
                <Button compact icon={Share2} title={_t("m_2938f2ed")} onPress={() => void shareLink(`/garaj/${id}`)} />
              </Row>
            </Panel>
            <SearchBox label={_t("m_a05271ff")} placeholder={_t("m_a05271ff")} value={q} onChange={setQ} />
            <Resource state={vehicles}>
              {(d) => (
                <>
                  <PublicCars items={d.items} remove={g.owned ? (variantId) => void act(() => request(`/community/spaces/${id}/members`, { variantId, active: false }, "PUT"), _t("m_b9ceed09")) : undefined} />
                  {!d.items.length ? <Empty icon={Car} title={term ? _t("m_f10b8afe") : g.owned ? _t("m_4875e64c") : _t("m_3de4bf6b")} text={g.owned && !term ? _t("m_3a548fe5") : undefined} /> : null}
                  <Steps page={page} setPage={setPage} more={d.hasMore} />
                </>
              )}
            </Resource>
            <Lists g={g} />
            {sheet === "pick" ? <CollectionPicker title={_t("m_fb8d2cde")} hint={_t("m_354a58c3")} close={() => setSheet("")} done={(variantIds) => act(() => request(`/community/spaces/${id}/members`, { variantIds }), _t("m_af6bc470"))} /> : null}
            {sheet === "share" ? <PostComposer space={id} close={() => setSheet("")} /> : null}
          </>
        )}
      </Resource>
    </Screen>
  );
}
function Lists({ g }: { g: Data }) {
  useHCTranslation(["common"]);

  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const { data } = useResource<Data>(`/community/profiles/${g.public_id}/lists?space=${g.id}&page=${page}`, revision);
  if (!data?.items?.length && page === 1) return null;
  return (
    <>
      <T kind="h2">{_t("m_25ebc760")}</T>
      {data?.items.map((l: Data) => <SharedListCard key={l.id} list={l} username={g.username} />)}
      <Steps page={page} setPage={setPage} more={!!data?.hasMore} />
    </>
  );
}
