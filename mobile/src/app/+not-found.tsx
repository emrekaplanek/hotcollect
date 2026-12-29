import { useRouter } from "expo-router";
import React from "react";
import { Empty, Screen } from "@/ui/kit";
export default function NotFound() {
  const router = useRouter();
  return <Screen><Empty title="Bu sayfa bulunamadı." text="Ana sayfaya dönerek devam edebilirsin." action="Ana Sayfa" onAction={() => router.replace("/")} /></Screen>;
}
