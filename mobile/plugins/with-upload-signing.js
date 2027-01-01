const { withAppBuildGradle } = require("expo/config-plugins");

// Signs the Android release with the Play upload key when HOTCOLLECT_UPLOAD_KEYSTORE is set while Gradle runs.
// Only variable names reach android/; the key and its password stay outside the repository. Without the variable a
// release keeps the debug key of Expo's template, as the trial APKs do; Google Play refuses such a package.
const CONFIG = `        release {
            def upload = System.getenv('HOTCOLLECT_UPLOAD_KEYSTORE')
            if (upload) {
                def secret = System.getenv('HOTCOLLECT_UPLOAD_PASSWORD')
                if (!secret) throw new GradleException('HOTCOLLECT_UPLOAD_PASSWORD is not set.')
                storeFile file(upload)
                storePassword secret
                keyAlias System.getenv('HOTCOLLECT_UPLOAD_ALIAS') ?: 'hotcollect-upload'
                keyPassword secret
            }
        }
`;
const CHOICE = "signingConfig System.getenv('HOTCOLLECT_UPLOAD_KEYSTORE') ? signingConfigs.release : signingConfigs.debug";

const sign = (gradle) => {
  const result = gradle
    .replace(/signingConfigs \{\n/, (found) => found + CONFIG)
    .replace(/(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/, (_, before) => before + CHOICE);
  // A changed template must stop the build here, not give a package signed with the wrong key.
  if (!result.includes(CONFIG) || !result.includes(CHOICE)) throw new Error("with-upload-signing: app/build.gradle has an unexpected form.");
  return result;
};

module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes(CHOICE)) mod.modResults.contents = sign(mod.modResults.contents);
    return mod;
  });
