"""Render a 1280 x 640 APInexGate social card with Python 3 and Pillow.

Optional asset tooling, not an application dependency. Pass --font and
--bold-font to use installed TrueType fonts on non-macOS machines.
The dashboard is a synthetic illustration, not a live customer screenshot.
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
    args = parser.parse_args()
    for path in (args.font, args.bold_font):
        if not Path(path).is_file():
            parser.error(f'Font not found: {path}. Pass --font and --bold-font explicitly.')

    width, height = 1280, 640
    cream, ink = '#f5f1e8', '#191d2a'
    gold, rust = '#b58c4f', '#c15c3d'
    white, muted = '#f6f5fa', '#c2c6d4'
    canvas = Image.new('RGB', (width * SCALE, height * SCALE), '#111522')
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

    def text(x, y, value, size, color, weight=False):
        font = ImageFont.truetype(args.bold_font if weight else args.font, round(size * SCALE))
        bounds = draw.textbbox((x * SCALE, y * SCALE), value, font=font, anchor='lt')
        assert bounds[2] <= width * SCALE - 30 * SCALE, f'Text exceeds right safe area: {value}'
        assert bounds[3] <= height * SCALE - 25 * SCALE, f'Text exceeds bottom safe area: {value}'
        draw.text((x * SCALE, y * SCALE), value, font=font, fill=color, anchor='lt')

    def spaced(x, y, value, size, color, spacing=2):
        font = ImageFont.truetype(args.bold_font, size * SCALE)
        for char in value:
            draw.text((round(x * SCALE), y * SCALE), char, font=font, fill=color, anchor='lt')
            x += draw.textlength(char, font=font) / SCALE + spacing

    # Two quiet, contrasting surfaces rather than a single tinted composition.
    box((0, 0, 612, 640), cream)
    box((612, 0, 616, 640), rust)
    box((1131, 0, 1280, 53), '#202637')
    box((1187, 53, 1280, 110), '#202637')
    box((1228, 110, 1280, 160), '#202637')
    line([(1156, 486), (1218, 486), (1218, 604), (1280, 604)], '#2d3447', 2)

    # Use the actual APInex X silhouette, extracted from the public brand mark.
    mark = Image.open(ROOT / 'public/brand/mark.png').convert('RGB')
    mark = mark.crop((773, 437, 947, 583)).resize((45 * SCALE, 38 * SCALE), Image.Resampling.LANCZOS)
    mask = mark.convert('L').point(lambda value: min(255, max(0, (value - 35) * 3)))
    logo = Image.new('RGB', mark.size, gold)
    canvas.paste(logo, (60 * SCALE, 54 * SCALE), mask)
    spaced(120, 64, 'APINEX', 21, '#303646', spacing=3)

    text(58, 139, 'APInexGate', 70, ink, True)
    box((61, 225, 113, 230), rust, 2)
    text(60, 265, 'Your own', 40, '#252b3b', True)
    text(60, 314, 'AI API storefront.', 40, '#252b3b', True)
    text(62, 390, 'Billing, subscriptions & customer keys.', 21, '#50596a')
    text(62, 422, 'One APInex upstream. Your brand.', 21, '#50596a')

    box((60, 483, 241, 528), '#242937', 12)
    spaced(80, 499, 'SELF-HOSTED', 14, '#f7f5ef', spacing=1.2)
    box((254, 483, 402, 528), '#e9e1d2', 12)
    spaced(275, 499, 'MIT LICENSE', 14, '#55452e', spacing=1)
    text(62, 578, 'apinex.bond/resell', 21, '#383f4e', True)

    spaced(653, 49, 'YOUR BRAND. YOUR CONTROL.', 14, '#e0c18d', spacing=1.5)

    # A readable dashboard illustration; no scraped prices, customer data or
    # tiny screenshots pretending to demonstrate real account performance.
    shadow = Image.new('RGBA', canvas.size)
    ImageDraw.Draw(shadow).rounded_rectangle((646 * SCALE, 110 * SCALE, 1224 * SCALE, 466 * SCALE),
                                             radius=22 * SCALE, fill=(0, 0, 0, 95))
    shadow = shadow.filter(ImageFilter.GaussianBlur(14 * SCALE))
    canvas.paste(shadow, (0, 0), shadow)
    draw = ImageDraw.Draw(canvas)

    box((651, 91, 1220, 459), '#1b2030', 20, '#495163')
    box((652, 92, 1219, 140), '#2b3243', 19)
    box((652, 120, 1219, 140), '#2b3243')
    for x, color in [(677, '#ef8c79'), (697, '#edc574'), (717, '#96cbb0')]:
        draw.ellipse(((x - 5) * SCALE, 110 * SCALE, (x + 5) * SCALE, 120 * SCALE), fill=color)
    text(747, 108, 'console.your-brand.com', 17, '#e7e8f1', True)

    box((652, 141, 729, 438), '#171c29')
    # Minimal icon-only navigation keeps the illustration legible at link size.
    for y in [166, 221, 276, 331, 386]:
        if y == 166:
            box((666, y - 5, 716, y + 35), '#3b342b', 9)
        for dx in [0, 11]:
            for dy in [0, 11]:
                box((681 + dx, y + 5 + dy, 688 + dx, y + 12 + dy),
                    '#e4c38d' if y == 166 else '#939cac', 1)
    line([(730, 141), (730, 438)], '#343c4e')

    text(751, 163, 'Storefront overview', 26, white, True)
    text(752, 199, 'Customer access, in one place.', 15, muted)

    for x, label, value, color in [
        (751, 'Wallets', 'USD balance', '#e7c589'),
        (900, 'Subscriptions', 'Token plans', '#b6d9c1'),
        (1049, 'API keys', 'Client access', '#c9c6ef'),
    ]:
        box((x, 235, x + 132, 321), '#262d3d', 10, '#414a5d')
        text(x + 13, 250, label, 16, muted)
        text(x + 13, 283, value, 16, color, True)

    text(752, 347, 'YOUR CATALOG', 12, '#c3c9d6', True)
    text(1043, 347, 'YOUR PRICING', 12, '#c3c9d6', True)
    line([(752, 369), (1181, 369)], '#414a5d')
    text(752, 385, 'Models & subscriptions', 17, white, True)
    box((1106, 381, 1181, 408), '#253d36', 8)
    text(1121, 389, 'Active', 13, '#c1ead7', True)
    text(753, 431, 'INTERFACE ILLUSTRATION', 11, '#b8becc')

    text(653, 497, 'One upstream. Your storefront.', 26, '#f0d19a', True)

    for x, end, label in [(652, 787, 'APInex'), (827, 1000, 'Your gateway'), (1040, 1220, 'Customers')]:
        box((x, 549, end, 592), '#202737', 11, '#4a5368')
        text(x + 20, 563, label, 17, white, True)
    for x in [797, 1010]:
        line([(x, 570), (x + 20, 570)], '#d8b47a', 2)
        line([(x + 15, 565), (x + 20, 570), (x + 15, 575)], '#d8b47a', 2)

    output = ROOT / 'public/brand/social-preview-gateway.png'
    canvas.resize((width, height), Image.Resampling.LANCZOS).save(output, optimize=True)
    print(f'{output}: {width} x {height}')


if __name__ == '__main__':
    main()
