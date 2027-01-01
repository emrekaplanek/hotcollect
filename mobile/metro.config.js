const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const path=require("node:path");
config.watchFolders=[...(config.watchFolders||[]),path.resolve(__dirname,"../localization")];
config.resolver.nodeModulesPaths=[path.resolve(__dirname,"node_modules"),...(config.resolver.nodeModulesPaths||[])];
// These values are written into the bundle. Without them in the key, Metro's cache can reuse those of an earlier build.
config.cacheVersion = [config.cacheVersion, process.env.EXPO_PUBLIC_API_URL, process.env.EXPO_PUBLIC_HIDE_PRO_AND_ADS].join("|");
// The store version without ads carries no native ad code, and the library stops the app when that is missing.
// An empty module is enough: src/lib/ads.tsx never reaches the library while ads are hidden.
if (process.env.EXPO_PUBLIC_HIDE_PRO_AND_ADS === "1")
  config.resolver.resolveRequest = (context, name, platform) =>
    name === "react-native-google-mobile-ads" ? { type: "empty" } : context.resolveRequest(context, name, platform);

module.exports = config;
