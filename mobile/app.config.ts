import type { ExpoConfig } from "expo/config";

// One place for both stores: the shown version and an integer that grows with every store build.
import { buildNumber, version } from "./package.json";

const api = process.env.EXPO_PUBLIC_API_URL ?? "";
const production = process.env.APP_ENV === "production";
if (production && !api.startsWith("https://"))
  throw new Error("Üretim derlemesi için EXPO_PUBLIC_API_URL https:// ile başlamalı.");
// Universal Links / App Links work only after the domain serves the files described in docs/MOBILE_RELEASE_CHECKLIST.md.
const host = process.env.HOTCOLLECT_LINK_HOST;

// AdMob app IDs are fixed inside a build. Without them the app carries Google's sample IDs and can show only sample ads.
const admob = { ios: process.env.HOTCOLLECT_ADMOB_IOS, android: process.env.HOTCOLLECT_ADMOB_ANDROID };

// Store version without Pro and ads. The same variable reaches the screens through src/lib/config.ts.
const proHidden = process.env.EXPO_PUBLIC_HIDE_PRO_AND_ADS === "1";

const config: ExpoConfig = {
  name: "HotCollect",
  slug: "hotcollect",
  scheme: "hotcollect",
  version,
  orientation: "default",
  locales:{en:"./localization/en.json",tr:"./localization/tr.json"},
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
      CFBundleDevelopmentRegion: "en",
      CFBundleLocalizations: ["en","tr"],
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
    blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.READ_MEDIA_IMAGES", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE",
      // Only non-personalized ads are requested, so the advertising ID is not needed.
      "com.google.android.gms.permission.AD_ID",
      // No part of a build without ads may bring Android's ad services back.
      ...(proHidden ? ["AD_ID", "ATTRIBUTION", "TOPICS", "CUSTOM_AUDIENCE"].map((name) => `android.permission.ACCESS_ADSERVICES_${name}`) : []),
      ...(production ? ["android.permission.SYSTEM_ALERT_WINDOW"] : [])],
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
    // Android shows only a 192-wide circle of the splash image, so the logo is smaller there.
    ["expo-splash-screen", { image: "./assets/logo-black.png", imageWidth: 220, android: { imageWidth: 165 }, backgroundColor: "#eef0f2", dark: { image: "./assets/logo-white.png", backgroundColor: "#15171b" } }],
    ["expo-camera", { cameraPermission: "The camera is used to photograph your model vehicle.", microphonePermission: false, recordAudioAndroid: false }],
    ["expo-image-picker", { photosPermission: "Choose a vehicle photo from your photo library.", cameraPermission: "The camera is used to photograph your model vehicle.", microphonePermission: false }],
    "@react-native-community/datetimepicker",
    // Left out of a build without ads, together with the library itself (react-native.config.js, metro.config.js).
    ...(proHidden ? [] : [["react-native-google-mobile-ads", {
      iosAppId: admob.ios ?? "ca-app-pub-3940256099942544~1458002511",
      androidAppId: admob.android ?? "ca-app-pub-3940256099942544~3347511713",
      skAdNetworkItems: ["cstr6suwn9.skadnetwork"],
    }] as [string, unknown]]),
    "expo-iap",
    "@bacons/apple-targets",
    ["./plugins/with-widget-edition", { hidden: proHidden }],
    ["./plugins/with-local-http", { enabled: !production }],
    "./plugins/with-upload-signing",
  ],
  experiments: { typedRoutes: false },
  // Written by "eas init" output into the environment; without it EAS commands stop, local builds do not need it.
  extra: { admob: { ios: !!admob.ios, android: !!admob.android }, ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}) },
};
export default config;
