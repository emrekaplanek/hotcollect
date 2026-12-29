/** Home and Lock Screen widgets that open the camera for a carded or an uncarded car. */
module.exports = {
  type: "widget",
  name: "HotCollectScan",
  displayName: "HotCollect",
  bundleIdentifier: ".scan",
  deploymentTarget: "16.4",
  // One copy for both platforms: the web's scan artwork (client/src/assets/scan) without the caption drawn into it.
  images: {
    carded: "../../modules/scan-widget/android/src/main/res/drawable-nodpi/scan_widget_carded_art.jpg",
    loose: "../../modules/scan-widget/android/src/main/res/drawable-nodpi/scan_widget_loose_art.jpg",
  },
  colors: {
    $accent: "#f97316",
    $widgetBackground: { color: "#1c1f24", darkColor: "#1c1f24" },
  },
};
