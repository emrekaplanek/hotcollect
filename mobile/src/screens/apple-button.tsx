import React, { useEffect, useState } from "react";
import { apple } from "@/lib/auth";
import { useApp } from "@/lib/state";

/** Apple's own button, shown only when the server, the build and the device all support it. */
export function AppleButton() {
  const { session, signIn, dark } = useApp();
  const [available, setAvailable] = useState(false);
  const module = session?.apple ? apple() : null;
  useEffect(() => {
    let live = true;
    void module?.isAvailableAsync().then((yes) => live && setAvailable(yes), () => undefined);
    return () => void (live = false);
  }, [module]);
  if (!module || !available) return null;
  return (
    <module.AppleAuthenticationButton
      buttonType={module.AppleAuthenticationButtonType.SIGN_IN}
      buttonStyle={dark ? module.AppleAuthenticationButtonStyle.WHITE : module.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={12}
      style={{ height: 50, width: "100%" }}
      onPress={() => void signIn("apple")}
    />
  );
}
