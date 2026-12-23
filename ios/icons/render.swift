// Renders SF Symbols as masks (white on clear, gray and alpha PNG) from the symbols installed with
// macOS. Run it with `npm run icons`, which passes the names; xinshou approved drawing the app's own
// SF Symbols in this mock-up on 2026-12-12.
import AppKit
import ImageIO

let pointSize = 84.0
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let weights: [String: NSFont.Weight] = [
  "light": .light, "regular": .regular, "medium": .medium, "semibold": .semibold, "bold": .bold, "heavy": .heavy,
]
var sizes: [String: [Double]] = [:]
for name in CommandLine.arguments.dropFirst(2) {
  let parts = name.split(whereSeparator: { "@+".contains($0) }).map(String.init)
  let config = NSImage.SymbolConfiguration(pointSize: pointSize, weight: weights[parts[1]]!, scale: parts.count > 2 ? .large : .medium)
  guard let image = NSImage(systemSymbolName: parts[0], accessibilityDescription: nil)?.withSymbolConfiguration(config) else {
    print("no symbol \(parts[0])")
    exit(1)
  }
  let (width, height) = (Int(image.size.width.rounded(.up)), Int(image.size.height.rounded(.up)))
  var rect = CGRect(x: 0, y: 0, width: width, height: height)
  let context = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  context.clip(to: rect, mask: image.cgImage(forProposedRect: &rect, context: nil, hints: nil)!)
  context.setFillColor(gray: 1, alpha: 1)
  context.fill(CGRect(x: 0, y: 0, width: width, height: height))
  let file = CGImageDestinationCreateWithURL(folder.appendingPathComponent("\(name).png") as CFURL, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(file, context.makeImage()!, nil)
  CGImageDestinationFinalize(file)
  sizes[name] = [Double(width) / pointSize, Double(height) / pointSize].map { ($0 * 10000).rounded() / 10000 }
}
let encoder = JSONEncoder()
encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
try encoder.encode(sizes).write(to: folder.appendingPathComponent("sizes.json"))
print("rendered \(sizes.count) symbols")
