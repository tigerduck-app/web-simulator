// Renders SF Symbols as masks (white on clear, gray and alpha PNG) from the symbols installed with
// macOS. Run it with `npm run icons`, which passes the names; xinshou approved drawing the app's own
// SF Symbols in this mock-up on 2026-12-12.
import AppKit
import ImageIO

/// Of a picture for any size. A name that ends in `~17` gets one of its own for 17 points at three pixels a point,
/// whose edges lie on whole pixels as iOS's do.
let anySize = 84.0
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let weights: [String: NSFont.Weight] = [
  "light": .light, "regular": .regular, "medium": .medium, "semibold": .semibold, "bold": .bold, "heavy": .heavy, "black": .black,
]
var sizes: [String: [Double]] = [:]

/// The symbol as a mask, drawn as an app in this language gets it.
func mask(_ name: String, _ language: String) -> (image: CGImage, height: Double, drop: Double, pointSize: Double) {
  let named = name.split(separator: "~")
  let pointSize = named.count > 1 ? Double(named[1])! * 3 : anySize
  let parts = named[0].split(whereSeparator: { "@+".contains($0) }).map(String.init)
  let layers = parts.contains("layers")
  let drawn = { (points: Double) -> NSImage in
    var config = NSImage.SymbolConfiguration(pointSize: points, weight: weights[parts[1]]!, scale: parts.contains("large") ? .large : parts.contains("small") ? .small : .medium)
    if layers { config = config.applying(NSImage.SymbolConfiguration(hierarchicalColor: .white)) }
    guard let image = NSImage(systemSymbolName: parts[0], accessibilityDescription: nil)?.withSymbolConfiguration(config)?.withLocale(Locale(identifier: language)) else {
      print("no symbol \(parts[0])")
      exit(1)
    }
    return image
  }
  let image = drawn(pointSize)
  // iOS centres a symbol by its alignment rectangle, so the picture has that in its middle. AppKit rounds the
  // rectangle, which a picture ten times as large makes up for.
  let large = drawn(pointSize * 10)
  let right = ((large.alignmentRect.midX - large.size.width / 2) / 5).rounded()
  let up = ((large.alignmentRect.midY - large.size.height / 2) / 5).rounded()
  let (width, height) = (Int(image.size.width + abs(right)), Int(image.size.height + abs(up)))
  let rect = CGRect(x: max(0, -right), y: max(0, -up), width: image.size.width, height: image.size.height)
  let context = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  var whole = CGRect(origin: .zero, size: image.size)
  let picture = image.cgImage(forProposedRect: &whole, context: nil, hints: nil)!
  // Layers differ only in how clear they are, which a clip would lose.
  if layers {
    context.draw(picture, in: rect)
    return (context.makeImage()!, image.size.height, -up / 2, pointSize)
  }
  context.clip(to: rect, mask: picture)
  context.setFillColor(gray: 1, alpha: 1)
  context.fill(CGRect(x: 0, y: 0, width: width, height: height))
  return (context.makeImage()!, image.size.height, -up / 2, pointSize)
}

/// A menu's symbol of 17 points, drawn as UIKit does: each pixel is as clear as the part of it that is covered, and
/// the symbol begins between two pixels, `x` right of and `y` below one.
func menuMask(_ name: String, x: Double, y: Double) -> (image: CGImage, height: Double, drop: Double, pointSize: Double) {
  let (pointSize, fine) = (51.0, 20)
  let parts = name.split(separator: "@").map(String.init)
  let config = NSImage.SymbolConfiguration(pointSize: pointSize * 10, weight: weights[parts[1]]!, scale: .medium)
  let image = NSImage(systemSymbolName: parts[0], accessibilityDescription: nil)!.withSymbolConfiguration(config)!
  let (left, down) = ((x * Double(fine)).rounded(), (y * Double(fine)).rounded())
  let (wide, high) = (image.size.width * 2, image.size.height * 2)
  let (width, height) = (Int(((wide + left) / Double(fine)).rounded(.up)), Int(((high + down) / Double(fine)).rounded(.up)))
  var whole = CGRect(origin: .zero, size: image.size)
  let picture = image.cgImage(forProposedRect: &whole, context: nil, hints: nil)!
  return (covered(picture, in: CGRect(x: left, y: Double(height * fine) - down - high, width: wide, height: high), width: width, height: height, fine: fine), Double(height), 0, pointSize)
}

/// `picture`, drawn `fine` times as large in `rect`, as a mask whose pixels are as clear as the part of them it covers.
func covered(_ picture: CGImage, in rect: CGRect, width: Int, height: Int, fine: Int) -> CGImage {
  // A context of alpha alone would draw the edges thinner.
  let large = CGContext(
    data: nil, width: width * fine, height: height * fine, bitsPerComponent: 8, bytesPerRow: width * fine * 2,
    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  large.draw(picture, in: rect)
  let seen = large.data!.assumingMemoryBound(to: UInt8.self)
  let context = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 2,
    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  let pixels = context.data!.assumingMemoryBound(to: UInt8.self)
  for row in 0..<height {
    for column in 0..<width {
      var sum = 0
      for i in 0..<fine { for j in 0..<fine { sum += Int(seen[((row * fine + i) * width * fine + column * fine + j) * 2 + 1]) } }
      let alpha = UInt8((sum + fine * fine / 2) / (fine * fine))
      (pixels[(row * width + column) * 2], pixels[(row * width + column) * 2 + 1]) = (alpha, alpha)
    }
  }
  return context.makeImage()!
}

/// A symbol whose place between the pixels is known from the app's shots: as large as `plain`, with its middle
/// `x` right of and `y` below the picture's, and each pixel as clear as the part of it that is covered.
func placedMask(_ name: String, _ language: String, x: Double, y: Double, plain: (image: CGImage, height: Double, drop: Double, pointSize: Double)) -> (image: CGImage, height: Double, drop: Double, pointSize: Double) {
  let fine = 10
  let named = name.split(separator: "~")
  let parts = named[0].split(whereSeparator: { "@+".contains($0) }).map(String.init)
  let config = NSImage.SymbolConfiguration(pointSize: plain.pointSize * Double(fine), weight: weights[parts[1]]!, scale: parts.contains("large") ? .large : .medium)
  let image = NSImage(systemSymbolName: parts[0], accessibilityDescription: nil)!.withSymbolConfiguration(config)!.withLocale(Locale(identifier: language))
  let (width, height) = (plain.image.width, plain.image.height)
  let place = CGPoint(
    x: ((Double(width) / 2 + x) * Double(fine) - image.alignmentRect.midX).rounded(),
    y: ((Double(height) / 2 - y) * Double(fine) - image.alignmentRect.midY).rounded())
  var whole = CGRect(origin: .zero, size: image.size)
  let picture = image.cgImage(forProposedRect: &whole, context: nil, hints: nil)!
  return (covered(picture, in: CGRect(origin: place, size: image.size), width: width, height: height, fine: fine), plain.height, plain.drop, plain.pointSize)
}

/// The picture's width and height, the height a layout counts, and how far above the picture's middle the middle
/// of that height lies, each as a share of the point size.
func write(_ symbol: (image: CGImage, height: Double, drop: Double, pointSize: Double), _ name: String) {
  let image = symbol.image
  let file = CGImageDestinationCreateWithURL(folder.appendingPathComponent("\(name).png") as CFURL, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(file, image, nil)
  CGImageDestinationFinalize(file)
  sizes[name] = [Double(image.width), Double(image.height), symbol.height, symbol.drop].map { ($0 / symbol.pointSize * 100000).rounded() / 100000 }
}

let places = try JSONDecoder().decode([String: [Double]].self, from: Data(contentsOf: folder.appendingPathComponent("menu.json")))
for (name, place) in places { write(menuMask(name, x: place[0] - place[0].rounded(.down), y: place[1] - place[1].rounded(.down)), "\(name)~menu") }
let phases = try JSONDecoder().decode([String: [Double]].self, from: Data(contentsOf: folder.appendingPathComponent("phases.json")))
for name in CommandLine.arguments.dropFirst(2) {
  let drawn = { (language: String) in
    let plain = mask(name, language)
    guard let phase = phases[name] else { return plain }
    return placedMask(name, language, x: phase[0], y: phase[1], plain: plain)
  }
  let (english, chinese) = (drawn("en"), drawn("zh-Hant"))
  write(english, name)
  // A few symbols are letters, which Chinese has its own of.
  let bytes = { (image: CGImage) in image.dataProvider!.data! as Data }
  if bytes(english.image) != bytes(chinese.image) { write(chinese, "\(name).zh") } else { try? FileManager.default.removeItem(at: folder.appendingPathComponent("\(name).zh.png")) }
}
let encoder = JSONEncoder()
encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
try encoder.encode(sizes).write(to: folder.appendingPathComponent("sizes.json"))
print("rendered \(sizes.count) symbols")
