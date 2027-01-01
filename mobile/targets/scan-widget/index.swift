import SwiftUI
import WidgetKit

// Widget text follows the system language; no account or preference data is shared with the extension.
private func scanText(_ tr: String, _ en: String) -> String {
  Locale.current.language.languageCode?.identifier == "tr" ? tr : en
}
// `proHidden` comes from Edition.swift, which prebuild writes: a build without Pro does not name it here either.
private func widgetText(_ tr: String, _ en: String) -> String {
  scanText(tr, en) + (proHidden ? "" : scanText(" Pro üyelere özel.", " For Pro members."))
}
// The widget holds no account data. It only opens the app, which checks the plan and the sign-in.
enum ScanKind: String {
  case carded, loose
  var title: String { self == .carded ? scanText("Kartonetli", "Carded") : scanText("Kartonetsiz", "Loose") }
  var symbol: String { self == .carded ? "rectangle.portrait.on.rectangle.portrait" : "car.side" }
  var url: URL { URL(string: "hotcollect://scan?type=\(rawValue)&from=widget")! }
}

struct ScanEntry: TimelineEntry { let date: Date }
struct ScanProvider: TimelineProvider {
  func placeholder(in context: Context) -> ScanEntry { ScanEntry(date: .now) }
  func getSnapshot(in context: Context, completion: @escaping (ScanEntry) -> Void) { completion(ScanEntry(date: .now)) }
  func getTimeline(in context: Context, completion: @escaping (Timeline<ScanEntry>) -> Void) {
    completion(Timeline(entries: [ScanEntry(date: .now)], policy: .never))
  }
}

let orange = Color(red: 0.976, green: 0.451, blue: 0.086)
let ink = Color(red: 0.11, green: 0.122, blue: 0.141)

extension View {
  // iOS 17 wants the background declared, so that it can be removed on the Lock Screen and in StandBy.
  @ViewBuilder func scanBackground() -> some View {
    if #available(iOS 17.0, *) { containerBackground(ink, for: .widget) } else { padding().background(ink) }
  }
}

// The scan artwork of the app, on its own black background, with the scan type below it.
struct ScanTile: View {
  let kind: ScanKind
  var body: some View {
    VStack(spacing: 0) {
      art.scaledToFit().padding(.vertical, 3).frame(maxWidth: .infinity, maxHeight: .infinity)
      Text(kind.title).font(.footnote.bold()).lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(ink)
        .padding(.vertical, 4).frame(maxWidth: .infinity).background(orange)
    }
    .background(.black)
    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(scanText("\(kind.title) araç tara", "Scan a \(kind.title.lowercased()) vehicle"))
  }
  // A tinted Home Screen would otherwise turn the picture into a plain block.
  @ViewBuilder var art: some View {
    if #available(iOS 18.0, *) { Image(kind.rawValue).resizable().widgetAccentedRenderingMode(.fullColor) } else { Image(kind.rawValue).resizable() }
  }
}

struct BothView: View {
  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text("HotCollect · Hızlı tarama").font(.caption.bold()).foregroundStyle(.white)
      HStack(spacing: 10) {
        Link(destination: ScanKind.carded.url) { ScanTile(kind: .carded) }
        Link(destination: ScanKind.loose.url) { ScanTile(kind: .loose) }
      }
    }
    .scanBackground()
  }
}

struct SingleView: View {
  @Environment(\.widgetFamily) var family
  let kind: ScanKind
  var body: some View {
    Group {
      if family == .accessoryCircular {
        ZStack {
          AccessoryWidgetBackground()
          Image(systemName: kind.symbol).font(.system(size: 22, weight: .semibold))
        }
        .accessibilityLabel(scanText("\(kind.title) araç tara", "Scan a \(kind.title.lowercased()) vehicle"))
        .accessoryBackground()
      } else {
        VStack(alignment: .leading, spacing: 10) {
          Text("HotCollect").font(.caption.bold()).foregroundStyle(.white)
          ScanTile(kind: kind)
        }
        .scanBackground()
      }
    }
    .widgetURL(kind.url)
  }
}
extension View {
  @ViewBuilder func accessoryBackground() -> some View {
    if #available(iOS 17.0, *) { containerBackground(.clear, for: .widget) } else { self }
  }
}

struct BothWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "HotCollectScan", provider: ScanProvider()) { _ in BothView() }
      .configurationDisplayName(Text(scanText("Hızlı tarama", "Quick scan")))
      .description(Text(widgetText("Kartonetli veya kartonetsiz aracını tek dokunuşla tara.", "Scan a carded or loose vehicle with one tap.")))
      .supportedFamilies([.systemMedium])
  }
}
struct CardedWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "HotCollectScanCarded", provider: ScanProvider()) { _ in SingleView(kind: .carded) }
      .configurationDisplayName(Text(scanText("Kartonetli tara", "Scan carded")))
      .description(Text(widgetText("Kartonetli aracını tek dokunuşla tara.", "Scan a carded vehicle with one tap.")))
      .supportedFamilies([.systemSmall, .accessoryCircular])
  }
}
struct LooseWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "HotCollectScanLoose", provider: ScanProvider()) { _ in SingleView(kind: .loose) }
      .configurationDisplayName(Text(scanText("Kartonetsiz tara", "Scan loose")))
      .description(Text(widgetText("Kartonetsiz aracını tek dokunuşla tara.", "Scan a loose vehicle with one tap.")))
      .supportedFamilies([.systemSmall, .accessoryCircular])
  }
}

@main struct ScanWidgets: WidgetBundle {
  var body: some Widget {
    BothWidget()
    CardedWidget()
    LooseWidget()
  }
}
