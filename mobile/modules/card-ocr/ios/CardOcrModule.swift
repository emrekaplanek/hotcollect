import CoreGraphics
import ExpoModulesCore
import ImageIO
import Vision

/// Card text is read on the device only. Text and photos are never logged.
public class CardOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CardOcr")

    AsyncFunction("recognize") { (base64: String, top: Double, bottom: Double, scale: Double) -> [[String: Any]] in
      let image = try prepare(try decode(base64), top: top, bottom: bottom, scale: scale)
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

private func prepare(_ image: CGImage, top: Double, bottom: Double, scale: Double) throws -> CGImage {
  let height = Double(image.height)
  let y = (height * top).rounded(.down)
  let band = CGRect(x: 0, y: y, width: Double(image.width), height: max(1, (height * bottom).rounded() - y))
  guard let cut = image.cropping(to: band) else { throw CardOcrException() }
  if scale <= 1 { return cut }
  let size = CGSize(width: (Double(cut.width) * scale).rounded(), height: (Double(cut.height) * scale).rounded())
  guard let context = CGContext(data: nil, width: Int(size.width), height: Int(size.height), bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { throw CardOcrException() }
  context.interpolationQuality = .high
  context.draw(cut, in: CGRect(origin: .zero, size: size))
  guard let result = context.makeImage() else { throw CardOcrException() }
  return result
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
