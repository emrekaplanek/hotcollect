const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

// Android blocks plain HTTP in release builds. A trial APK has to reach the backend on the developer's own machine
// (adb reverse tcp:3000 tcp:3000), so localhost alone is opened there. Debug builds and production stay as they are.
const FILES = {
  "AndroidManifest.xml": `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:networkSecurityConfig="@xml/local_http"/>
</manifest>
`,
  "res/xml/local_http.xml": `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false"/>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">localhost</domain>
  </domain-config>
</network-security-config>
`,
};

module.exports = (config, { enabled }) =>
  withDangerousMod(config, ["android", (mod) => {
    const root = path.join(mod.modRequest.platformProjectRoot, "app/src/release");
    for (const [name, content] of Object.entries(FILES)) {
      const file = path.join(root, name);
      // Removed as well, so that a production build in an existing android/ folder does not inherit it.
      if (!enabled) fs.rmSync(file, { force: true });
      else {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
      }
    }
    return mod;
  }]);
