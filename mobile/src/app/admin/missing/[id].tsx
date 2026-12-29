import { useLocalSearchParams } from "expo-router";
import React from "react";
import { MissingReport } from "@/screens/missing";

export default function Missing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MissingReport key={id} id={id} />;
}
