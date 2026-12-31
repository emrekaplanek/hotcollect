const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const path=require("node:path");
config.watchFolders=[...(config.watchFolders||[]),path.resolve(__dirname,"../localization")];
config.resolver.nodeModulesPaths=[path.resolve(__dirname,"node_modules"),...(config.resolver.nodeModulesPaths||[])];
// The server address is written into the bundle. Without it in the key, Metro's cache can reuse the address of an earlier build.
config.cacheVersion = [config.cacheVersion, process.env.EXPO_PUBLIC_API_URL].join("|");

module.exports = config;
