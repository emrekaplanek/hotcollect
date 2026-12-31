import {t as _t} from "../../lib/locale-core";
import { useLocalSearchParams } from "expo-router";
import React from "react";
import { Forum } from "@/screens/social";
import { Screen } from "@/ui/kit";
/** The first item of a topic page is the topic itself, followed by its replies. */
export default function Topic() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Screen title={_t("m_1b462bb4")}><Forum key={id} parent={id} /></Screen>;
}
