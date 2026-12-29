import React from "react";
import { VerificationList } from "@/screens/verification";
import { Screen } from "@/ui/kit";
export default function Requests() {
  return <Screen title="Doğrulama Taleplerim" subtitle="Sonuçlandığında bildirim alırsın. Koleksiyonuna sen eklersin."><VerificationList /></Screen>;
}
