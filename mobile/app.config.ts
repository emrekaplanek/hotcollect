import type { ExpoConfig } from "expo/config";

// One place for both stores: the shown version and an integer that grows with every store build.
import { buildNumber, version } from "./package.json";

const api = process.env.EXPO_PUBLIC_API_URL ?? "";
const production = process.env.APP_ENV === "production";
if (production && !api.startsWith("https://"))
  throw new Error("Üretim derlemesi için EXPO_PUBLIC_API_URL https:// ile başlamalı.");
// Universal Links / App Links work only after the domain serves the files described in docs/MOBILE_RELEASE_CHECKLIST.md.
const host = process.env.HOTCOLLECT_LINK_HOST;

const config: ExpoConfig = {
  name: "HotCollect",
  slug: "hotcollect",
  scheme: "hotcollect",
  version,
  orientation: "default",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: process.env.HOTCOLLECT_IOS_BUNDLE ?? "com.hotcollect.app",
    buildNumber: String(buildNumber),
    supportsTablet: true,
    // Needs a paid Apple Developer team; a free team cannot sign a build with this entitlement.
    usesAppleSignIn: process.env.HOTCOLLECT_APPLE_SIGN_IN === "1",
    associatedDomains: host ? [`applinks:${host}`] : undefined,
    infoPlist: {
      CFBundleDevelopmentRegion: "tr",
      ITSAppUsesNonExemptEncryption: false,
      // Plain HTTP is allowed only for local addresses during development. Expo's template allows it unless it is set here.
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: !production },
    },
  },
  android: {
    package: process.env.HOTCOLLECT_ANDROID_PACKAGE ?? "com.hotcollect.app",
    versionCode: buildNumber,
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: "#15171b" },
    allowBackup: false,
    blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.READ_MEDIA_IMAGES", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE", ...(production ? ["android.permission.SYSTEM_ALERT_WINDOW"] : [])],
    intentFilters: host
      ? [{ action: "VIEW", autoVerify: true, category: ["BROWSABLE", "DEFAULT"], data: [{ scheme: "https", host, pathPrefix: "/u/" }, { scheme: "https", host, pathPrefix: "/garaj/" }] }]
      : undefined,
  },
  plugins: [
    "expo-router",
    // The exp+hotcollect address belongs to the development client only.
    ["expo-dev-client", { addGeneratedScheme: !production }],
    "expo-font",
    "expo-web-browser",
    ["expo-secure-store", { faceIDPermission: false }],
    ["expo-splash-screen", { image: "./assets/logo-black.png", imageWidth: 220, backgroundColor: "#f7f6f2", dark: { image: "./assets/logo-white.png", backgroundColor: "#15171b" } }],
    ["expo-camera", { cameraPermission: "Aracının fotoğrafını çekmek için kamera kullanılır.", microphonePermission: false, recordAudioAndroid: false }],
    ["expo-image-picker", { photosPermission: "Seçtiğin araç fotoğrafını kullanmak için galeri açılır.", cameraPermission: "Aracının fotoğrafını çekmek için kamera kullanılır.", microphonePermission: false }],
    "@react-native-community/datetimepicker",
    ["./plugins/with-local-http", { enabled: !production }],
  ],
  experiments: { typedRoutes: false },
  // Written by "eas init" output into the environment; without it EAS commands stop, local builds do not need it.
  extra: process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : undefined,
};
export default config;
