const { withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

// The widget's own description names the Pro plan. A build without Pro (EXPO_PUBLIC_HIDE_PRO_AND_ADS=1) must not.
// Android: the app's own string replaces the one of modules/scan-widget. iPhone: a generated file the widget reads.
const NAME = "scan_widget_edition.xml";
const TEXT = { values: "Scan a carded or loose vehicle with one tap.", "values-tr": "Kartonetli veya kartonetsiz aracını tek dokunuşla tara." };

module.exports = (config, { hidden }) => {
  config = withDangerousMod(config, ["android", (mod) => {
    for (const [folder, text] of Object.entries(TEXT)) {
      const file = path.join(mod.modRequest.platformProjectRoot, "app/src/main/res", folder, NAME);
      // Removed as well, so that an ordinary build in an existing android/ folder does not inherit it.
      if (!hidden) fs.rmSync(file, { force: true });
      else {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="scan_widget_description">${text}</string>\n</resources>\n`);
      }
    }
    return mod;
  }]);
  return withDangerousMod(config, ["ios", (mod) => {
    fs.writeFileSync(path.join(mod.modRequest.projectRoot, "targets/scan-widget/Edition.swift"), `// Written by plugins/with-widget-edition.js at every prebuild; do not edit.\nlet proHidden = ${!!hidden}\n`);
    return mod;
  }]);
};
