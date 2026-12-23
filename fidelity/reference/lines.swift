import SwiftUI

// Reads [{ text, lang, size, weight, width }] from a file and prints, for each, where SwiftUI begins its lines, in UTF-16.
struct Ask: Decodable { let text, lang: String; let size, weight, width: Double }

/// SwiftUI sets a text of a text style with care for words, and one of a plain size without.
let styles: [(Double, Font)] = [(11, .caption2), (12, .caption), (13, .footnote), (15, .subheadline), (16, .callout), (17, .body), (20, .title3), (22, .title2), (28, .title), (34, .largeTitle)]
let weights: [Double: Font.Weight] = [500: .medium, 600: .semibold, 700: .bold]

@MainActor final class Box { var starts: [Int] = [] }

@MainActor func starts(_ ask: Ask) -> [Int] {
    let box = Box()
    let font = styles.first { abs($0.0 - ask.size) <= 0.2 }?.1 ?? .system(size: ask.size)
    let view = Text(verbatim: ask.text)
        .font(font).fontWeight(weights[ask.weight])
        .frame(width: ask.width, alignment: .leading).fixedSize(horizontal: false, vertical: true)
        .overlayPreferenceValue(Text.LayoutKey.self) { found -> Color in
            box.starts = found.first?.layout.map { line in
                line.flatMap { $0.characterIndices.compactMap { Int("\($0)".filter(\.isNumber)) } }.min() ?? 0
            } ?? []
            return .clear
        }
        .environment(\.locale, Locale(identifier: ask.lang == "zh" ? "zh-Hant" : "en"))
        .typesettingLanguage(Locale.Language(identifier: ask.lang == "zh" ? "zh-Hant" : "en"))
    let renderer = ImageRenderer(content: view)
    renderer.scale = 1
    _ = renderer.cgImage
    return Array(box.starts.dropFirst())
}

MainActor.assumeIsolated {
    let asks = try! JSONDecoder().decode([Ask].self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
    print(String(data: try! JSONEncoder().encode(asks.map(starts)), encoding: .utf8)!)
}
