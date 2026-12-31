jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
// Replaces the native reader; each test decides what the "card" says.
jest.mock("./modules/card-ocr", () => ({ __esModule: true, default: { recognize: jest.fn(async () => []), brightness: jest.fn(async () => 120) } }));
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn() };
  const params = {};
  return { __esModule: true, router, useRouter: () => router, useLocalSearchParams: () => params, usePathname: () => "/", useFocusEffect: (fn) => require("react").useEffect(fn, []), Stack: { Screen: () => null } };
});
// The ad and store services exist only in a real build; tests look at what the app asks from them.
jest.mock("react-native-google-mobile-ads", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    __esModule: true,
    AdEventType: { LOADED: "loaded", OPENED: "opened", CLICKED: "clicked" }, BannerAdSize: { MEDIUM_RECTANGLE: "MEDIUM_RECTANGLE" }, MaxAdContentRating: { G: "G" }, TestIds: { BANNER: "test-banner", INTERSTITIAL: "test-interstitial" },
    AdsConsentPrivacyOptionsRequirementStatus: { REQUIRED: "REQUIRED" }, AdsConsent: { showPrivacyOptionsForm: jest.fn(async () => ({})), gatherConsent: jest.fn(async () => ({})), getConsentInfo: jest.fn(async () => ({ canRequestAds: true })) },
    MobileAds: () => ({ setRequestConfiguration: jest.fn(async () => undefined), initialize: jest.fn(async () => []) }),
    BannerAd: ({ unitId }) => React.createElement(Text, null, "ad:" + unitId),
    InterstitialAd: { createForAdRequest: jest.fn(() => ({ addAdEventListener: jest.fn(), load: jest.fn(), show: jest.fn(async () => undefined) })) },
  };
});
// The settings form asks before it is left; the tests call that question themselves.
jest.mock("@react-navigation/native", () => ({ ...jest.requireActual("@react-navigation/native"), usePreventRemove: jest.fn(), useNavigation: () => ({ dispatch: jest.fn() }) }));
jest.mock("expo-crypto", () => ({ ...jest.requireActual("expo-crypto"), randomUUID: () => require("crypto").randomUUID() }));
jest.mock("expo-iap", () => ({
  __esModule: true,
  purchaseUpdatedListener: jest.fn(() => ({ remove: jest.fn() })), purchaseErrorListener: jest.fn(() => ({ remove: jest.fn() })),
  initConnection: jest.fn(async () => true), endConnection: jest.fn(async () => true), fetchProducts: jest.fn(async () => []), requestPurchase: jest.fn(async () => null),
  finishTransaction: jest.fn(async () => undefined), getAvailablePurchases: jest.fn(async () => []), deepLinkToSubscriptions: jest.fn(async () => undefined), isUserCancelledError: jest.fn(() => false),
}));

// Existing regression fixtures are Turkish; localization tests explicitly switch languages.
require("./src/lib/locale-core").publishLocale("tr-TR");
