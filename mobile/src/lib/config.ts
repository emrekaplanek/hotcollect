// Built in at bundle time; never put a secret here.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000").replace(/\/+$/, "");
/** The first store version carries no Pro sale and no ads. A build-time choice; unset keeps everything as it is. */
export const PRO_AND_ADS_HIDDEN = process.env.EXPO_PUBLIC_HIDE_PRO_AND_ADS === "1";
