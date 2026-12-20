"""Generate the custom Vektor lettering and app assets from shared vector outlines."""

from pathlib import Path
from PIL import Image, ImageDraw

PUBLIC = Path(__file__).resolve().parents[1] / "frontend" / "public"
INK, PAPER, SIGNAL = "#191918", "#faf9f6", "#ec392b"
# A 40-unit cap height. The terminal of the V repeats the cut of the K.
V = "0,0 14,0 22,26 32,0 46,0 28,40 15,40"
SLASH = "18,0 28,0 22,16"
LETTERS = [
    (0, V),
    (47, "0,0 34,0 34,10 13,10 13,15 31,15 31,24 13,24 13,30 34,30 34,40 0,40"),
    (85, "0,0 13,0 13,15 26,0 42,0 24,19 40,40 24,40 13,24 13,40 0,40"),
    (127, "0,0 39,0 39,11 26,11 26,40 13,40 13,11 0,11"),
    (168, "8,0 34,0 42,8 42,32 34,40 8,40 0,32 0,8"),
    (214, "0,0 33,0 40,7 40,21 33,27 42,40 27,40 19,28 13,28 13,40 0,40"),
]
COUNTERS = [
    (168, "15,10 27,10 29,12 29,28 27,30 15,30 13,28 13,12"),
    (214, "13,10 25,10 27,12 27,16 25,18 13,18"),
]
M = "0,40 0,17 7,17 13,28 19,17 26,17 26,40 19,40 19,29 14,38 12,38 7,29 7,40"
TAG = [(266, M), (295, M), (323, "0,40 9,17 18,17 27,40 19,40 18,36 9,36 8,40")]
HOLE = (323, "11,31 13.5,24 16,31")


def points(offset, outline):
    for pair in outline.split():
        x, y = map(float, pair.split(","))
        yield (offset + x + (40 - y) * 0.14, y + 1)


def groups(short):
    return (
        ([LETTERS[0]], [], [(0, SLASH)], [])
        if short
        else (LETTERS, COUNTERS, TAG + [(0, SLASH)], [HOLE])
    )


def vector(short, ink, accent):
    width = 52 if short else 352
    body = ""
    a, b, c, d = groups(short)
    for paths, color in [(a + b, ink), (c + d, accent)]:
        data = "".join(
            "M" + " ".join(f"{x:g},{y:g}" for x, y in points(*p)) + "Z" for p in paths
        )
        body += f'<path fill="{color}" fill-rule="evenodd" d="{data}"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 42">{body}</svg>\n'


def raster(width, short=False, ink=INK, accent=SIGNAL):
    scale = width / (52 if short else 352)
    h = round(scale * 42)
    image = Image.new("RGBA", (width * 4, h * 4))
    draw = ImageDraw.Draw(image)
    for paths, color in zip(
        groups(short), [ink, (0, 0, 0, 0), accent, (0, 0, 0, 0)], strict=True
    ):
        for path in paths:
            draw.polygon(
                [(x * scale * 4, y * scale * 4) for x, y in points(*path)], fill=color
            )
    return image.resize((width, h), Image.Resampling.LANCZOS)


def draw_mark(size, tile=False):
    icon = Image.new("RGBA", (size, size), INK if tile else (0, 0, 0, 0))
    mark = raster(round(size * 0.81), True, PAPER, "#ff4939")
    icon.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return icon


def main():
    for mode, ink, accent in [("light", INK, "#c52b1d"), ("dark", PAPER, "#ff5949")]:
        (PUBLIC / f"vektor-{mode}.svg").write_text(vector(False, ink, accent))
        (PUBLIC / f"monogram-{mode}.svg").write_text(vector(True, ink, accent))
        raster(512, True, ink, accent).save(PUBLIC / f"vektor-symbol-{mode}.png")
    badge = vector(True, PAPER, "#ff4939").replace(
        'viewBox="0 0 52 42">',
        f'viewBox="-5 -10 62 62"><rect x="-5" y="-10" width="62" height="62" rx="10" fill="{INK}"/>',
    )
    (PUBLIC / "favicon.svg").write_text(badge)
    for name, size in [("favicon", 192), ("apple-touch-icon", 180), ("app-icon", 512)]:
        draw_mark(size, True).convert("RGB").save(PUBLIC / f"{name}.png")
    draw_mark(64, True).save(
        PUBLIC / "favicon.ico", sizes=[(i, i) for i in (16, 24, 32, 48, 64)]
    )
    cover = Image.new("RGB", (1200, 627), INK)
    word = raster(884, ink=PAPER, accent="#ff5949")
    cover.paste(word, (158, 261), word)
    cover.save(PUBLIC.parents[1] / "docs/brand/linkedin-cover.png")


if __name__ == "__main__":
    main()
