// Draws SF Symbols as iOS does, as masks of white on clear: render.swift <folder> <menu.json> <names.json>. It prints the width and height of each in
// pixels, and how much of it a layout leaves out where a badge hangs over: on the left, on the right, and above more than below.
// Run it with `npm run icons`; xinshou approved drawing the app's own SF Symbols in this mock-up on 2026-12-12.
import ImageIO
import UIKit

func read<Value: Decodable>(_ argument: Int) throws -> Value {
  try JSONDecoder().decode(Value.self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[argument])))
}
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let menu: [String: [Double]] = try read(2)
let names: [String] = try read(3)
let weights: [String: UIImage.SymbolWeight] = [
  "light": .light, "regular": .regular, "medium": .medium, "semibold": .semibold, "bold": .bold, "heavy": .heavy, "black": .black,
]

/// `name@weight+large+layers~17`: a name without a size is drawn at 28 points, for any.
func symbol(_ name: String, points: Double) -> UIImage {
  let parts = name.split(whereSeparator: { "@+~".contains($0) }).map(String.init)
  var look = UIImage.SymbolConfiguration(pointSize: points, weight: weights[parts[1]]!, scale: parts.contains("large") ? .large : parts.contains("small") ? .small : .medium)
  let isLayered = parts.contains("layers")
  if isLayered { look = look.applying(UIImage.SymbolConfiguration(hierarchicalColor: .white)) }
  // Some symbols have another drawing for a light page, which is the one named .inverse here.
  guard let image = UIImage(systemName: parts[0], withConfiguration: look.withTraitCollection(UITraitCollection(userInterfaceStyle: .dark))) else { fatalError("no symbol \(parts[0])") }
  return isLayered ? image : image.withTintColor(.white, renderingMode: .alwaysOriginal)
}

func gray(_ width: Int, _ height: Int) -> CGContext {
  CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 2,
    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
}

/// How clear each pixel is, three to a point.
func mask(_ image: UIImage) -> CGContext {
  let screen = UIGraphicsImageRendererFormat()
  screen.scale = 3
  screen.preferredRange = .standard
  let picture = UIGraphicsImageRenderer(size: image.size, format: screen).image { _ in image.draw(at: .zero) }.cgImage!
  // Where a third of a point comes out a trace too large, the renderer adds a pixel.
  let context = gray(Int((image.size.width * 3).rounded()), Int((image.size.height * 3).rounded()))
  context.draw(picture, in: CGRect(x: 0, y: context.height - picture.height, width: picture.width, height: picture.height))
  return context
}

/// A menu's symbol begins between two pixels, `x` right of and `y` below one: each pixel is as clear as the part of it that is covered.
func menuMask(_ name: String, x: Double, y: Double) -> CGContext {
  let fine = 20
  let picture = mask(symbol(name, points: 170)).makeImage()!
  let (left, down) = (Int((x * Double(fine)).rounded()), Int((y * Double(fine)).rounded()))
  let (wide, high) = (picture.width * 2, picture.height * 2)
  let (width, height) = ((left + wide + fine - 1) / fine, (down + high + fine - 1) / fine)
  let large = gray(width * fine, height * fine)
  large.draw(picture, in: CGRect(x: left, y: height * fine - down - high, width: wide, height: high))
  let context = gray(width, height)
  let from = large.data!.assumingMemoryBound(to: UInt8.self)
  let to = context.data!.assumingMemoryBound(to: UInt8.self)
  for row in 0..<height {
    for column in 0..<width {
      var sum = 0
      for i in 0..<fine { for j in 0..<fine { sum += Int(from[((row * fine + i) * width * fine + column * fine + j) * 2 + 1]) } }
      let alpha = UInt8((sum + fine * fine / 2) / (fine * fine))
      (to[(row * width + column) * 2], to[(row * width + column) * 2 + 1]) = (alpha, alpha)
    }
  }
  return context
}

var sizes: [String: [Int]] = [:]
func write(_ mask: CGContext, _ name: String, over: UIEdgeInsets = .zero) {
  let file = CGImageDestinationCreateWithURL(folder.appendingPathComponent("\(name).png") as CFURL, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(file, mask.makeImage()!, nil)
  CGImageDestinationFinalize(file)
  let pixels = [over.left, over.right, over.top - over.bottom].map { Int(($0 * 3).rounded()) }
  sizes[name] = [mask.width, mask.height] + (pixels == [0, 0, 0] ? [] : pixels)
}

for name in names {
  let image = symbol(name, points: Double(name.split(separator: "~").last!) ?? 28)
  write(mask(image), name, over: image.alignmentRectInsets)
}
for (name, place) in menu {
  write(menuMask(name, x: place[0] - place[0].rounded(.down), y: place[1] - place[1].rounded(.down)), "\(name)~menu~17")
}
let encoder = JSONEncoder()
encoder.outputFormatting = .sortedKeys
print(String(decoding: try encoder.encode(sizes), as: UTF8.self))
