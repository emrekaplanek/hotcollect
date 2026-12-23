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
