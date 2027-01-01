// The store version without Pro and ads leaves Google's ad library out of the native app.
// app.config.ts drops its plugin and metro.config.js its JavaScript for the same variable.
const hidden = process.env.EXPO_PUBLIC_HIDE_PRO_AND_ADS === "1";

module.exports = {
  dependencies: hidden ? { "react-native-google-mobile-ads": { platforms: { android: null, ios: null } } } : {},
};
