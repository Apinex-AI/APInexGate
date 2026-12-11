"""Render a 1280 x 640 Tokenation social card with Python 3 and Pillow.

Optional asset tooling, not an application dependency. Pass --font,
--bold-font and optionally --brand-font (Plus Jakarta Sans, variable)
to use installed TrueType fonts on non-macOS machines. The dashboard is
a synthetic illustration, not a live customer screenshot.
"""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SCALE = 3


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--font', default='/System/Library/Fonts/Supplemental/Arial.ttf')
    parser.add_argument('--bold-font', default='/System/Library/Fonts/Supplemental/Arial Bold.ttf')
    parser.add_argument('--brand-font', default='')
    args = parser.parse_args()
    for path in (args.font, args.bold_font):
        if not Path(path).is_file():
            parser.error(f'Font not found: {path}. Pass --font and --bold-font explicitly.')
    if args.brand_font and not Path(args.brand_font).is_file():
        parser.error(f'Brand font not found: {args.brand_font}')

    width, height = 1280, 640
    # Tokenation brand kit v2 palette.
    ink, rose = '#0F172A', '#D6387D'
    sunset_1, sunset_2 = '#FF8A5C', '#E5468F'
    mist = '#F7F8FA'
    bg, white, muted = '#F7F8FA', '#EDF0F6', '#8A93A6'
    slate, hairline = '#556173', '#232A47'
    panel, card, chrome = '#0F172A', '#1A2238', '#141B2E'
    canvas = Image.new('RGB', (width * SCALE, height * SCALE), ink)
    draw = ImageDraw.Draw(canvas)

    def box(bounds, fill, radius=0, outline=None, stroke=1):
        coords = tuple(round(v * SCALE) for v in bounds)
        if radius:
            draw.rounded_rectangle(coords, radius=radius * SCALE, fill=fill,
                                   outline=outline, width=stroke * SCALE)
        else:
            draw.rectangle(coords, fill=fill, outline=outline, width=stroke * SCALE)

    def line(points, color, stroke=1):
        draw.line([(round(x * SCALE), round(y * SCALE)) for x, y in points],
                  fill=color, width=stroke * SCALE)

    def heading_font(size):
        if args.brand_font:
            font = ImageFont.truetype(args.brand_font, round(size * SCALE))
            try:
                font.set_variation_by_axes([800])
            except Exception:
                pass
            return font
        return ImageFont.truetype(args.bold_font, round(size * SCALE))

    def text(x, y, value, size, color, weight=False):
        font = heading_font(size) if weight else ImageFont.truetype(args.font, round(size * SCALE))
        bounds = draw.textbbox((x * SCALE, y * SCALE), value, font=font, anchor='lt')
        assert bounds[2] <= width * SCALE - 30 * SCALE, f'Text exceeds right safe area: {value}'
        assert bounds[3] <= height * SCALE - 25 * SCALE, f'Text exceeds bottom safe area: {value}'
        draw.text((x * SCALE, y * SCALE), value, font=font, fill=color, anchor='lt')

    def spaced(x, y, value, size, color, spacing=2, weight=True):
        font = heading_font(size) if weight else ImageFont.truetype(args.font, round(size * SCALE))
        for char in value:
            draw.text((round(x * SCALE), y * SCALE), char, font=font, fill=color, anchor='lt')
            x += draw.textlength(char, font=font) / SCALE + spacing

    def hex_rgb(value):
        value = value.lstrip('#')
        return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))

    def draw_coin(x, y, size):
        """Coin mark: 135-degree sunset gradient, 63% ring, white T."""
        s = round(size * SCALE)
        grad = Image.new('RGB', (s, s))
        grad_draw = ImageDraw.Draw(grad)
        start, end = hex_rgb(sunset_1), hex_rgb(sunset_2)
        span = 2 * s - 1
        for i in range(span):
            t = i / (span - 1)
            grad_draw.line([(i, 0), (0, i)],
                           fill=tuple(round(a + (b - a) * t) for a, b in zip(start, end)))
        coin = Image.new('RGBA', (s, s))
        mask = Image.new('L', (s, s), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, s - 1, s - 1), fill=255)
        coin.paste(grad, (0, 0), mask)
        coin_draw = ImageDraw.Draw(coin)
        ring = round(12.8 / 512 * s)
        coin_draw.ellipse((s * 0.078125, s * 0.355469, s * 0.921875, s * 0.644531),
                          outline=(255, 255, 255, 160), width=ring)
        t_outline = [(217.6, 158.72), (294.4, 158.72), (294.4, 189.44), (271.36, 189.44),
                     (271.36, 353.28), (240.64, 353.28), (240.64, 189.44), (217.6, 189.44)]
        coin_draw.polygon([(round(px / 512 * s), round(py / 512 * s)) for px, py in t_outline],
                          fill=(255, 255, 255, 255))
        canvas.paste(coin, (round(x * SCALE), round(y * SCALE)), coin)

    # Light storefront panel and dark console panel.
    box((0, 0, 612, 640), bg)
    box((612, 0, 616, 640), rose)
    box((1131, 0, 1280, 53), chrome)
    box((1187, 53, 1280, 110), chrome)
    box((1228, 110, 1280, 160), chrome)
    line([(1156, 486), (1218, 486), (1218, 604), (1280, 604)], '#26304A', 2)

    # Coin mark from the brand kit.
    draw_coin(58, 44, 104)

    text(58, 172, 'Tokenation', 70, ink, True)
    box((61, 258, 113, 263), rose, 2)
    text(60, 290, 'Satu API,', 40, ink, True)
    text(60, 339, 'semua model.', 40, ink, True)
    text(62, 410, 'Top-up rupiah, satu API key, semua model.', 21, slate)
    text(62, 442, 'Harga & brand toko sepenuhnya milik Anda.', 21, slate)

    box((60, 498, 241, 543), ink, 12)
    spaced(80, 514, 'SELF-HOSTED', 14, white, spacing=1.2)
    box((254, 498, 402, 543), rose, 12)
    spaced(275, 514, 'MIT LICENSE', 14, white, spacing=1)

    text(62, 588, 'tokenation.biz.id', 21, ink, True)

    spaced(653, 49, 'BRAND ANDA. KENDALI ANDA.', 14, '#F0629C', spacing=1.5)

    # A readable dashboard illustration; no scraped prices, customer data or
    # tiny screenshots pretending to demonstrate real account performance.
    shadow = Image.new('RGBA', canvas.size)
    ImageDraw.Draw(shadow).rounded_rectangle((646 * SCALE, 110 * SCALE, 1224 * SCALE, 466 * SCALE),
                                             radius=22 * SCALE, fill=(0, 0, 0, 110))
    shadow = shadow.filter(ImageFilter.GaussianBlur(14 * SCALE))
    canvas.paste(shadow, (0, 0), shadow)
    draw = ImageDraw.Draw(canvas)

    box((651, 91, 1220, 459), panel, 20, '#232A47')
    box((652, 92, 1219, 140), card, 19)
    box((652, 120, 1219, 140), card)
    for x, color in [(677, '#FF7B72'), (697, '#FFD166'), (717, '#7EE0B1')]:
        draw.ellipse(((x - 5) * SCALE, 110 * SCALE, (x + 5) * SCALE, 120 * SCALE), fill=color)
    text(747, 108, 'console.tokenation.biz.id', 17, white, True)

    box((652, 141, 729, 438), '#0B1120')
    # Minimal icon-only navigation keeps the illustration legible at link size.
    for y in [166, 221, 276, 331, 386]:
        if y == 166:
            box((666, y - 5, 716, y + 35), '#3A2030', 9)
        for dx in [0, 11]:
            for dy in [0, 11]:
                box((681 + dx, y + 5 + dy, 688 + dx, y + 12 + dy),
                    rose if y == 166 else '#6B7386', 1)
    line([(730, 141), (730, 438)], hairline)

    text(751, 163, 'Ringkasan toko', 26, white, True)
    text(752, 199, 'Saldo pelanggan, dalam satu tempat.', 15, muted)

    for x, label, value, color in [
        (751, 'Dompet', 'Saldo Rp', '#F3A6C6'),
        (900, 'Langganan', 'Paket token', '#7EE0B1'),
        (1049, 'API key', 'Akses klien', rose),
    ]:
        box((x, 235, x + 132, 321), card, 10, '#232A47')
        text(x + 13, 250, label, 16, muted)
        text(x + 13, 283, value, 16, color, True)

    text(752, 347, 'KATALOG ANDA', 12, '#8A93A6', True)
    text(1043, 347, 'HARGA ANDA', 12, '#8A93A6', True)
    line([(752, 369), (1181, 369)], '#232A47')
    text(752, 385, 'Model & langganan', 17, white, True)
    box((1106, 381, 1181, 408), '#14324A', 8)
    text(1121, 389, 'Aktif', 13, '#9BE7C8', True)
    text(753, 431, 'ILUSTRASI INTERFACE', 11, '#6B7386')

    text(653, 497, 'Satu upstream. Toko milik Anda.', 26, white, True)

    for x, end, label in [(652, 787, 'APInex'), (827, 1000, 'Gateway Anda'), (1040, 1220, 'Pelanggan')]:
        box((x, 549, end, 592), chrome, 11, '#232A47')
        text(x + 20, 563, label, 17, white, True)
    for x in [797, 1010]:
        line([(x, 570), (x + 20, 570)], rose, 2)
        line([(x + 15, 565), (x + 20, 570), (x + 15, 575)], rose, 2)

    output = ROOT / 'public/brand/social-preview-tokenation.png'
    canvas.resize((width, height), Image.Resampling.LANCZOS).save(output, optimize=True)
    print(f'{output}: {width} x {height}')


if __name__ == '__main__':
    main()
