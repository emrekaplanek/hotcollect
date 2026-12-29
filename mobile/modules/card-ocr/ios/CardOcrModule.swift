import CoreGraphics
import ExpoModulesCore
import ImageIO
import Vision

/// Card text is read on the device only. Text and photos are never logged.
public class CardOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CardOcr")

    AsyncFunction("recognize") { (base64: String, area: [Double], scale: Double, mode: String) -> [[String: Any]] in
      let image = try prepare(try decode(base64), area: area, scale: scale, mode: mode)
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      // Model names and product codes are not dictionary words.
      request.usesLanguageCorrection = false
      request.recognitionLanguages = ["en-US"]
      try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
      return (request.results ?? []).compactMap { line($0, CGFloat(image.width), CGFloat(image.height)) }
    }

    AsyncFunction("brightness") { (base64: String) -> Double in
      let side = 64
      var pixels = [UInt8](repeating: 0, count: side * side)
      let image = try decode(base64)
      let drawn = pixels.withUnsafeMutableBytes { buffer -> Bool in
        guard let context = CGContext(data: buffer.baseAddress, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
        context.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
        return true
      }
      guard drawn else { throw CardOcrException() }
      return Double(pixels.reduce(0) { $0 + Int($1) }) / Double(pixels.count)
    }
  }
}

internal final class CardOcrException: Exception {
  override var reason: String { "Photo could not be read" }
}

private func decode(_ base64: String) throws -> CGImage {
  guard let data = Data(base64Encoded: base64),
    let source = CGImageSourceCreateWithData(data as CFData, nil),
    let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
  else { throw CardOcrException() }
  return image
}

private func prepare(_ image: CGImage, area: [Double], scale: Double, mode: String) throws -> CGImage {
  guard area.count == 4 else { throw CardOcrException() }
  let (width, height) = (Double(image.width), Double(image.height))
  let (left, top) = ((width * area[0]).rounded(.down), (height * area[1]).rounded(.down))
  let part = CGRect(x: left, y: top, width: max(1, (width * area[2]).rounded() - left), height: max(1, (height * area[3]).rounded() - top))
  guard let cut = image.cropping(to: part) else { throw CardOcrException() }
  if scale <= 1 && mode == "plain" { return cut }
  let turned = mode == "turned"
  let size = CGSize(width: max(1, (Double(cut.width) * scale).rounded()), height: max(1, (Double(cut.height) * scale).rounded()))
  let (columns, rows) = turned ? (Int(size.height), Int(size.width)) : (Int(size.width), Int(size.height))
  guard let context = CGContext(data: nil, width: columns, height: rows, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { throw CardOcrException() }
  context.interpolationQuality = .high
  if turned {
    context.translateBy(x: 0, y: size.width)
    context.rotate(by: -.pi / 2)
  }
  context.draw(cut, in: CGRect(origin: .zero, size: size))
  if mode == "light" { try darken(context) }
  guard let result = context.makeImage() else { throw CardOcrException() }
  return result
}

/// Inverts the brightest channel: white, but also red print on black becomes dark on white.
private func darken(_ context: CGContext) throws {
  guard let data = context.data else { throw CardOcrException() }
  let row = context.bytesPerRow
  let pixels = data.bindMemory(to: UInt8.self, capacity: row * context.height)
  for y in 0..<context.height {
    for x in 0..<context.width {
      let i = y * row + x * 4
      let value = 255 - max(pixels[i], pixels[i + 1], pixels[i + 2])
      pixels[i] = value
      pixels[i + 1] = value
      pixels[i + 2] = value
    }
  }
}

/// Vision reports three levels (0.3, 0.5, 1.0). They are mapped to the 0-100 scale of the shared text rules.
private func percent(_ confidence: Float) -> Double {
  confidence >= 0.9 ? 95 : confidence >= 0.45 ? 80 : 60
}

private func box(_ rect: CGRect, _ width: CGFloat, _ height: CGFloat) -> [String: Double] {
  ["x0": Double(rect.minX * width), "y0": Double((1 - rect.maxY) * height), "x1": Double(rect.maxX * width), "y1": Double((1 - rect.minY) * height)]
}

private func line(_ observation: VNRecognizedTextObservation, _ width: CGFloat, _ height: CGFloat) -> [String: Any]? {
  guard let candidate = observation.topCandidates(1).first else { return nil }
  let text = candidate.string
  let confidence = percent(candidate.confidence)
  var words: [[String: Any]] = []
  for part in text.split(separator: " ") {
    var word: [String: Any] = ["text": String(part), "confidence": confidence]
    if let found = try? candidate.boundingBox(for: part.startIndex..<part.endIndex) {
      word["bbox"] = box(found.boundingBox, width, height)
    }
    words.append(word)
  }
  return ["text": text, "confidence": confidence, "bbox": box(observation.boundingBox, width, height), "words": words]
}
