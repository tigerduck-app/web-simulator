# Writes android/ui/advances.json, how wide Roboto's letters are, and takes the Traditional and the Simplified Chinese face out of the emulator's own collection, cut down to the letters the demo account and the app's
# texts use, for Chrome loads a page's font whole. Only for the comparison: it stays in .cache/android/fonts, where setup.mjs put the
# collection. Run as: uv run --no-project --with fonttools fonts.py
import json
import re
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).parents[2]
FONTS = ROOT / ".cache/android/fonts"
# Its faces are Japanese, Korean, Simplified, Traditional and Hong Kong Chinese. fonts.xml names one for each language, and an app in English
# gets the first there that has the letter, the simplified one.
FACES = {"TC": 3, "SC": 2}

words = "".join(json.dumps(json.loads((ROOT / "android/demo" / name).read_text()), ensure_ascii=False) for name in ("demo.json", "strings.json"))
for name, face in FACES.items():
    font = TTFont(FONTS / "NotoSansCJK-Regular.ttc", fontNumber=face)
    cut = subset.Subsetter(subset.Options(layout_features=["*"], name_IDs=["*"], notdef_outline=True))
    cut.populate(text=words + "一二三四五六日")
    cut.subset(font)
    font.save(FONTS / f"NotoSansCJK-{name}.otf")
    print(f"{name}: {len(set(words))} letters, {(FONTS / f'NotoSansCJK-{name}.otf').stat().st_size // 1024} KB")

# In hundredths of a pixel of the reference device, for the letters from the space to the tilde and then these marks, in each style of theme.css.
SCALE = 3
MARKS = "·–—‘’“”•…×"
styles = re.findall(r"^\.([\w-]+) \{ font-size: ([\d.]+)px; --weight: (\d+);(?: --apart: ([\d.]+);)?", (ROOT / "android/theme.css").read_text(), re.M)
advances = {}


def widths(weight, size):
    """How many pixels wide each of those letters is."""
    roboto = instantiateVariableFont(TTFont(FONTS / "Roboto-Regular.ttf"), {"wght": int(weight), "wdth": 100})
    return [roboto["hmtx"][roboto.getBestCmap()[code]][0] * float(size) * SCALE / roboto["head"].unitsPerEm for code in [*range(32, 127), *map(ord, MARKS)]]


def ligatures(weight, size):
    """How many pixels wide those letters are that Android draws as one."""
    roboto = instantiateVariableFont(TTFont(FONTS / "Roboto-Regular.ttf"), {"wght": int(weight), "wdth": 100})
    return {words: roboto["hmtx"][glyph][0] * float(size) * SCALE / roboto["head"].unitsPerEm for words, glyph in {"ffi": "uniFB03", "ffl": "uniFB04", "fi": "uniFB01", "fl": "uniFB02"}.items()}


for name, size, weight, _ in styles:
    advances[name] = [round(width * 100) for width in widths(weight, size)]


def kerning(font):
    """How much closer two letters stand than their widths say, in the font's own units: {first: {units: seconds}}."""
    letters = {}
    for code in range(32, 127):
        letters.setdefault(font.getBestCmap()[code], chr(code))
    # Android sets each word by itself, so a space moves nothing.
    letters = {name: letter for name, letter in letters.items() if letter != " "}
    table, pairs = font["GPOS"].table, {}
    lookups = sorted({index for record in table.FeatureList.FeatureRecord if record.FeatureTag == "kern" for index in record.Feature.LookupListIndex})
    for part in (part for index in lookups for part in table.LookupList.Lookup[index].SubTable):
        part = part.ExtSubTable if part.LookupType == 9 else part
        for first in letters.keys() & set(part.Coverage.glyphs) if part.LookupType == 2 else ():
            if part.Format == 1:
                found = {record.SecondGlyph: record.Value1 for record in part.PairSet[part.Coverage.glyphs.index(first)].PairValueRecord}
            else:
                classes = part.Class1Record[part.ClassDef1.classDefs.get(first, 0)].Class2Record
                found = {second: classes[part.ClassDef2.classDefs.get(second, 0)].Value1 for second in letters}
            for second in letters.keys() & found.keys():
                pairs.setdefault((letters[first], letters[second]), getattr(found[second], "XAdvance", 0))
    closer = {}
    for (first, second), units in sorted(pairs.items()):
        if units:
            closer.setdefault(first, {}).setdefault(units, []).append(second)
    return {first: {units: "".join(seconds) for units, seconds in rows.items()} for first, rows in closer.items()}


def pairs_of(weight):
    """What `kerning` finds in one weight, as {(first, second): units}."""
    found = kerning(instantiateVariableFont(TTFont(FONTS / "Roboto-Regular.ttf"), {"wght": weight, "wdth": 100}))
    return {(first, second): units for first, rows in found.items() for units, seconds in rows.items() for second in seconds}


def grouped(pairs):
    """The same pairs again as {first: {units: seconds}}."""
    closer = {}
    for (first, second), units in sorted(pairs.items()):
        closer.setdefault(first, {}).setdefault(units, []).append(second)
    return {first: {units: "".join(seconds) for units, seconds in rows.items()} for first, rows in closer.items()}


# Whole for the first weight, and for the others where they differ from it.
MAIN = 600
main = pairs_of(MAIN)
kerns = {MAIN: grouped(main)}
for weight in sorted({int(weight) for _, _, weight, _ in styles} - {MAIN}):
    own = pairs_of(weight)
    kerns[weight] = grouped({pair: own.get(pair, 0) for pair in main.keys() | own.keys() if own.get(pair, 0) != main.get(pair, 0)})
kern = json.dumps(kerns, separators=(",", ":"))
weights = json.dumps({name: int(weight) for name, _, weight, _ in styles})
joined = json.dumps({name: {words: round(width) for words, width in ligatures(weight, size).items()} for name, size, weight, _ in styles})
rows = ",\n".join(f'  "{name}": {json.dumps(advances[name], separators=(",", ":"))}' for name, *_ in styles)
apart = json.dumps({name: float(space or 0) for name, _, _, space in styles})
high = json.dumps({name: round(float(size) * SCALE, 3) for name, size, *_ in styles})
(ROOT / "android/ui/advances.json").write_text(f'{{\n "marks": {json.dumps(MARKS, ensure_ascii=False)},\n "weight": {weights},\n "apart": {apart},\n "high": {high},\n "kern": {kern},\n "joined": {joined},\n "letters": {{\n{rows}\n }}\n}}\n')
