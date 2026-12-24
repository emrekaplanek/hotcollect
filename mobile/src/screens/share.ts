import { Platform, Share } from "react-native";
import { API_URL } from "@/lib/config";
/** Shares only the address. It never changes who can see the profile, garage or list. */
export const shareLink = (path: string) => {
  const url = API_URL + path;
  return Share.share(Platform.OS === "ios" ? { url } : { message: url }).catch(() => undefined);
};
