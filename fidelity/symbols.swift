// Draws SF Symbols twenty times as large as a shot has them, for symbols.py: symbols.swift <folder> <name@weight~size>...
// middles.json holds where the middle of each one's alignment rectangle lies, from the picture's left and top.
import AppKit
import ImageIO

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let weights: [String: NSFont.Weight] = [
  "light": .light, "regular": .regular, "medium": .medium, "semibold": .semibold, "bold": .bold, "heavy": .heavy,
]
var middles: [String: [Double]] = [:]
for name in CommandLine.arguments.dropFirst(2) {
  let named = name.split(separator: "~")
  let parts = named[0].split(whereSeparator: { "@+".contains($0) }).map(String.init)
  let config = NSImage.SymbolConfiguration(pointSize: Double(named[1])! * 60, weight: weights[parts[1]]!, scale: parts.contains("large") ? .large : .medium)
  let image = NSImage(systemSymbolName: parts[0], accessibilityDescription: nil)!.withSymbolConfiguration(config)!.withLocale(Locale(identifier: "en"))
  let (width, height) = (Int(image.size.width), Int(image.size.height))
  let context = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  var whole = CGRect(origin: .zero, size: image.size)
  context.draw(image.cgImage(forProposedRect: &whole, context: nil, hints: nil)!, in: whole)
  let file = CGImageDestinationCreateWithURL(folder.appendingPathComponent("\(name).png") as CFURL, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(file, context.makeImage()!, nil)
  CGImageDestinationFinalize(file)
  middles[name] = [image.alignmentRect.midX, Double(height) - image.alignmentRect.midY]
}
try JSONEncoder().encode(middles).write(to: folder.appendingPathComponent("middles.json"))
