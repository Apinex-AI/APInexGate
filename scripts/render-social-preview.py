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
    # Tokenation brand kit palette.
    ink, blue = '#0E1330', '#2F6BFF'
    amber, mist = '#FFB020', '#F2F4F8'
    bg, white, muted = '#F7F8FB', '#EEF1F8', '#97A0BC'
    slate, hairline = '#5B6480', '#232A47'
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

    # Light storefront panel and dark console panel.
    box((0, 0, 612, 640), bg)
    box((612, 0, 616, 640), amber)
    box((1131, 0, 1280, 53), '#141A3A')
    box((1187, 53, 1280, 110), '#141A3A')
    box((1228, 110, 1280, 160), '#141A3A')
    line([(1156, 486), (1218, 486), (1218, 604), (1280, 604)], '#1B2244', 2)

    # Brand lockup from the public brand kit asset.
    logo = Image.open(ROOT / 'public/brand/logo.png').convert('RGBA')
    logo_w = 216
    logo_h = round(logo.height * logo_w / logo.width)
    logo = logo.resize((logo_w * SCALE, logo_h * SCALE), Image.Resampling.LANCZOS)
    canvas.paste(logo, (58 * SCALE, 50 * SCALE), logo)

    text(58, 139, 'Tokenation', 70, ink, True)
    box((61, 225, 113, 230), amber, 2)
    text(60, 265, 'Satu API,', 40, ink, True)
    text(60, 314, 'semua model.', 40, ink, True)
    text(62, 390, 'Top-up rupiah, satu API key, semua model.', 21, slate)
    text(62, 422, 'Harga & brand toko sepenuhnya milik Anda.', 21, slate)

    box((60, 483, 241, 528), ink, 12)
    spaced(80, 499, 'SELF-HOSTED', 14, white, spacing=1.2)
    box((254, 483, 402, 528), amber, 12)
    spaced(275, 499, 'MIT LICENSE', 14, ink, spacing=1)

    text(62, 578, 'tokenation.biz.id', 21, ink, True)

    spaced(653, 49, 'BRAND ANDA. KENDALI ANDA.', 14, amber, spacing=1.5)

    # A readable dashboard illustration; no scraped prices, customer data or
    # tiny screenshots pretending to demonstrate real account performance.
    shadow = Image.new('RGBA', canvas.size)
    ImageDraw.Draw(shadow).rounded_rectangle((646 * SCALE, 110 * SCALE, 1224 * SCALE, 466 * SCALE),
                                             radius=22 * SCALE, fill=(0, 0, 0, 110))
    shadow = shadow.filter(ImageFilter.GaussianBlur(14 * SCALE))
    canvas.paste(shadow, (0, 0), shadow)
    draw = ImageDraw.Draw(canvas)

    box((651, 91, 1220, 459), '#11162E', 20, '#2A3255')
    box((652, 92, 1219, 140), '#1A2140', 19)
    box((652, 120, 1219, 140), '#1A2140')
    for x, color in [(677, '#FF7B72'), (697, '#FFD166'), (717, '#7EE0B1')]:
        draw.ellipse(((x - 5) * SCALE, 110 * SCALE, (x + 5) * SCALE, 120 * SCALE), fill=color)
    text(747, 108, 'console.tokenation.biz.id', 17, white, True)

    box((652, 141, 729, 438), '#0B1026')
    # Minimal icon-only navigation keeps the illustration legible at link size.
    for y in [166, 221, 276, 331, 386]:
        if y == 166:
            box((666, y - 5, 716, y + 35), '#1D2B5C', 9)
        for dx in [0, 11]:
            for dy in [0, 11]:
                box((681 + dx, y + 5 + dy, 688 + dx, y + 12 + dy),
                    blue if y == 166 else '#6E7899', 1)
    line([(730, 141), (730, 438)], hairline)

    text(751, 163, 'Ringkasan toko', 26, white, True)
    text(752, 199, 'Saldo pelanggan, dalam satu tempat.', 15, muted)

    for x, label, value, color in [
        (751, 'Dompet', 'Saldo Rp', '#8FB0FF'),
        (900, 'Langganan', 'Paket token', '#7EE0B1'),
        (1049, 'API key', 'Akses klien', amber),
    ]:
        box((x, 235, x + 132, 321), '#1A2140', 10, '#2A3255')
        text(x + 13, 250, label, 16, muted)
        text(x + 13, 283, value, 16, color, True)

    text(752, 347, 'KATALOG ANDA', 12, '#AEB6D6', True)
    text(1043, 347, 'HARGA ANDA', 12, '#AEB6D6', True)
    line([(752, 369), (1181, 369)], '#2A3255')
    text(752, 385, 'Model & langganan', 17, white, True)
    box((1106, 381, 1181, 408), '#14324A', 8)
    text(1121, 389, 'Aktif', 13, '#9BE7C8', True)
    text(753, 431, 'ILUSTRASI INTERFACE', 11, '#8E97B8')

    text(653, 497, 'Satu upstream. Toko milik Anda.', 26, white, True)

    for x, end, label in [(652, 787, 'APInex'), (827, 1000, 'Gateway Anda'), (1040, 1220, 'Pelanggan')]:
        box((x, 549, end, 592), '#141A3A', 11, '#2A3255')
        text(x + 20, 563, label, 17, white, True)
    for x in [797, 1010]:
        line([(x, 570), (x + 20, 570)], blue, 2)
        line([(x + 15, 565), (x + 20, 570), (x + 15, 575)], blue, 2)

    output = ROOT / 'public/brand/social-preview-tokenation.png'
    canvas.resize((width, height), Image.Resampling.LANCZOS).save(output, optimize=True)
    print(f'{output}: {width} x {height}')


if __name__ == '__main__':
    main()
