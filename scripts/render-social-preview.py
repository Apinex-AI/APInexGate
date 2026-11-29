"""Render the repository card; optional asset tooling, not an app dependency.

Run with Python 3 and Pillow: python3 scripts/render-social-preview.py
Override font paths with --font and --bold-font on non-macOS hosts.
"""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent.parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--font', default='/System/Library/Fonts/Supplemental/Arial.ttf')
    parser.add_argument('--bold-font', default='/System/Library/Fonts/Supplemental/Arial Bold.ttf')
    args = parser.parse_args()
    for path in (args.font, args.bold_font):
        if not Path(path).is_file():
            parser.error(f'Font not found: {path}. Pass --font and --bold-font explicitly.')

    width, height = 1280, 640
    canvas = Image.new('RGB', (width, height))
    pixels = canvas.load()
    for y in range(height):
        for x in range(width):
            glow = max(0, 1 - ((x - 1050) ** 2 / 650 ** 2 + (y - 160) ** 2 / 480 ** 2))
            pixels[x, y] = (int(12 + glow * 27), int(14 + glow * 16), int(22 + glow * 44))
    draw = ImageDraw.Draw(canvas)
    regular = lambda size: ImageFont.truetype(args.font, size)
    bold = lambda size: ImageFont.truetype(args.bold_font, size)
    white, muted, purple, gold = '#f4f4fa', '#b7bacb', '#b799ff', '#dfbe7b'

    draw.rounded_rectangle((54, 40, 445, 74), radius=17, fill='#252130', outline='#4d3d66')
    draw.text((71, 49), 'OFFICIAL OPEN SOURCE  /  MIT LICENSE', font=bold(15), fill=purple)
    draw.text((51, 91), 'APInex', font=bold(82), fill=white)
    name_width = draw.textlength('APInex', font=bold(82))
    draw.text((51 + name_width, 91), 'Gate', font=bold(82), fill=gold)
    draw.text((56, 194), 'Self-hosted AI API storefront', font=regular(35), fill=white)
    draw.text((56, 237), 'with billing and subscriptions', font=regular(35), fill=white)
    draw.text((56, 293), 'YOUR DOMAIN. YOUR PRICING. POWERED BY APINEX.', font=bold(16), fill=muted)

    # Use public demo screenshots only; crop out price/model comparisons.
    screenshots = [
        ('CUSTOMER STOREFRONT', 'storefront.png', (210, 600, 1500, 980), 56),
        ('ADMIN CONTROL PLANE', 'admin-models.png', (0, 0, 2100, 670), 659),
    ]
    for label, filename, crop, x in screenshots:
        draw.text((x, 345), label, font=bold(15), fill=purple)
        draw.rounded_rectangle((x, 374, x + 565, 560), radius=12, fill='#1f2230', outline='#494054', width=2)
        source = Image.open(ROOT / 'public' / 'screenshots' / filename).convert('RGB').crop(crop)
        thumbnail = ImageOps.fit(source, (557, 178), method=Image.Resampling.LANCZOS)
        mask = Image.new('L', thumbnail.size)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, 556, 177), radius=9, fill=255)
        canvas.paste(thumbnail, (x + 4, 378), mask)

    draw.text((56, 593), 'apinex.bond/resell', font=bold(21), fill=gold)
    draw.text((845, 595), 'WALLETS  /  PLANS  /  VOUCHERS', font=bold(15), fill=muted)
    output = ROOT / 'public' / 'brand' / 'social-preview-gateway.png'
    canvas.save(output, optimize=True)
    print(f'{output}: {width} x {height}')


if __name__ == '__main__':
    main()
