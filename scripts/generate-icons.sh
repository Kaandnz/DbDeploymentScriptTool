#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ASSETS_DIR="$ROOT_DIR/backend/Assets"
TMP_DIR="$(mktemp -d /tmp/gecis-icons.XXXXXX)"
trap 'rm -rf "$TMP_DIR"' EXIT

mkdir -p "$ASSETS_DIR" "$TMP_DIR/cache" "$TMP_DIR/pngs"

# 1. Render crisp vector PNGs at all macOS & Windows icon sizes via CoreGraphics (Swift)
cat > "$TMP_DIR/render_icon.swift" <<'SWIFT'
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let outDir = CommandLine.arguments[1]
let sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024]
let colorSpace = CGColorSpaceCreateDeviceRGB()

func color(_ hex: UInt32, _ alpha: CGFloat = 1.0) -> CGColor {
    let r = CGFloat((hex >> 16) & 0xFF) / 255.0
    let g = CGFloat((hex >> 8) & 0xFF) / 255.0
    let b = CGFloat(hex & 0xFF) / 255.0
    return CGColor(colorSpace: colorSpace, components: [r, g, b, alpha])!
}

func renderIcon(size: Int, outPath: String) {
    guard let ctx = CGContext(
        data: nil,
        width: size,
        height: size,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else {
        fputs("Failed to create CGContext for size \(size)\n", stderr)
        exit(1)
    }

    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    ctx.interpolationQuality = .high

    let scale = CGFloat(size) / 1024.0
    ctx.translateBy(x: 0, y: CGFloat(size))
    ctx.scaleBy(x: scale, y: -scale)

    let inset: CGFloat = 96
    let tileRect = CGRect(x: inset, y: inset, width: 1024 - inset * 2, height: 1024 - inset * 2)
    let radius: CGFloat = 188
    let tilePath = CGPath(roundedRect: tileRect, cornerWidth: radius, cornerHeight: radius, transform: nil)

    // Soft drop shadow
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: 18 * scale), blur: 36 * scale, color: color(0x0A0D10, 0.36))
    ctx.addPath(tilePath)
    ctx.setFillColor(color(0x1C2127))
    ctx.fillPath()
    ctx.restoreGState()

    ctx.saveGState()
    ctx.addPath(tilePath)
    ctx.clip()

    let gradColors = [color(0x232A32), color(0x161B21)] as CFArray
    let grad = CGGradient(colorsSpace: colorSpace, colors: gradColors, locations: [0.0, 1.0])!
    ctx.drawLinearGradient(grad, start: CGPoint(x: 512, y: inset), end: CGPoint(x: 512, y: 1024 - inset), options: [])

    ctx.addPath(tilePath)
    ctx.setStrokeColor(color(0xFFFFFF, 0.12))
    ctx.setLineWidth(6)
    ctx.strokePath()

    // Top-right folio tab
    let tabRect = CGRect(x: 688, y: 170, width: 148, height: 42)
    let tabPath = CGPath(roundedRect: tabRect, cornerWidth: 12, cornerHeight: 12, transform: nil)
    ctx.addPath(tabPath)
    ctx.setFillColor(color(0xFFFFFF, 0.06))
    ctx.fillPath()
    ctx.addPath(tabPath)
    ctx.setStrokeColor(color(0xFFFFFF, 0.10))
    ctx.setLineWidth(2)
    ctx.strokePath()

    let spineX: CGFloat = 312
    let yTop: CGFloat = 330
    let yMid: CGFloat = 512
    let yBot: CGFloat = 694

    ctx.setStrokeColor(color(0x5A6472, 0.85))
    ctx.setLineWidth(14)
    ctx.setLineCap(.round)
    ctx.move(to: CGPoint(x: spineX, y: yTop))
    ctx.addLine(to: CGPoint(x: spineX, y: yBot))
    ctx.strokePath()

    func drawBar(x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat, fill: CGColor) {
        let rect = CGRect(x: x, y: y - h / 2, width: w, height: h)
        let path = CGPath(roundedRect: rect, cornerWidth: h / 2, cornerHeight: h / 2, transform: nil)
        ctx.addPath(path)
        ctx.setFillColor(fill)
        ctx.fillPath()
    }

    let nodeR: CGFloat = 52
    // PRE node (Copper)
    ctx.addEllipse(in: CGRect(x: spineX - nodeR, y: yTop - nodeR, width: nodeR * 2, height: nodeR * 2))
    ctx.setFillColor(color(0x1C2127))
    ctx.fillPath()
    ctx.addEllipse(in: CGRect(x: spineX - nodeR, y: yTop - nodeR, width: nodeR * 2, height: nodeR * 2))
    ctx.setStrokeColor(color(0xE38B3C))
    ctx.setLineWidth(16)
    ctx.strokePath()
    ctx.addEllipse(in: CGRect(x: spineX - 18, y: yTop - 18, width: 36, height: 36))
    ctx.setFillColor(color(0xE38B3C))
    ctx.fillPath()

    drawBar(x: 416, y: yTop - 14, w: 348, h: 28, fill: color(0xF5F3EE, 0.96))
    drawBar(x: 416, y: yTop + 26, w: 210, h: 18, fill: color(0x8D97A5, 0.55))

    // DEPLOY node (Steel Blue)
    ctx.addEllipse(in: CGRect(x: spineX - nodeR, y: yMid - nodeR, width: nodeR * 2, height: nodeR * 2))
    ctx.setFillColor(color(0x1C2127))
    ctx.fillPath()
    ctx.addEllipse(in: CGRect(x: spineX - nodeR, y: yMid - nodeR, width: nodeR * 2, height: nodeR * 2))
    ctx.setStrokeColor(color(0x6CB0F5))
    ctx.setLineWidth(16)
    ctx.strokePath()
    ctx.addEllipse(in: CGRect(x: spineX - 20, y: yMid - 20, width: 40, height: 40))
    ctx.setFillColor(color(0x6CB0F5))
    ctx.fillPath()

    drawBar(x: 416, y: yMid - 14, w: 300, h: 28, fill: color(0xD2D7DF, 0.90))
    drawBar(x: 416, y: yMid + 26, w: 175, h: 18, fill: color(0x8D97A5, 0.45))

    // POST / LIVE OK node (Emerald + checkmark)
    ctx.addEllipse(in: CGRect(x: spineX - nodeR, y: yBot - nodeR, width: nodeR * 2, height: nodeR * 2))
    ctx.setFillColor(color(0x2EA872))
    ctx.fillPath()

    ctx.setStrokeColor(color(0xFFFFFF, 0.98))
    ctx.setLineWidth(15)
    ctx.setLineCap(.round)
    ctx.setLineJoin(.round)
    ctx.move(to: CGPoint(x: spineX - 22, y: yBot + 2))
    ctx.addLine(to: CGPoint(x: spineX - 6, y: yBot + 18))
    ctx.addLine(to: CGPoint(x: spineX + 24, y: yBot - 16))
    ctx.strokePath()

    drawBar(x: 416, y: yBot - 14, w: 265, h: 28, fill: color(0xA4AFBD, 0.72))
    drawBar(x: 416, y: yBot + 26, w: 150, h: 18, fill: color(0x52C98D, 0.55))

    ctx.restoreGState()

    guard let image = ctx.makeImage() else { exit(1) }
    let url = URL(fileURLWithPath: outPath)
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else { exit(1) }
    CGImageDestinationAddImage(dest, image, nil)
    if !CGImageDestinationFinalize(dest) { exit(1) }
}

for s in sizes {
    renderIcon(size: s, outPath: "\(outDir)/\(s).png")
}
SWIFT

CLANG_MODULE_CACHE_PATH="$TMP_DIR/cache" swift -module-cache-path "$TMP_DIR/cache" "$TMP_DIR/render_icon.swift" "$TMP_DIR/pngs"
cp "$TMP_DIR/pngs/1024.png" "$ASSETS_DIR/AppIcon-1024.png"

# 2. Pack macOS AppIcon.icns & Windows app.ico cleanly from rendered PNGs
python3 - "$TMP_DIR/pngs" "$ASSETS_DIR/AppIcon.icns" "$ASSETS_DIR/app.ico" <<'PY'
import os, struct, sys

png_dir, out_icns, out_ico = sys.argv[1], sys.argv[2], sys.argv[3]

# Apple ICNS PNG chunks (supported natively across macOS)
icns_map = [
    (b"icp4", 16),
    (b"icp5", 32),
    (b"ic11", 32),   # 16x16@2x
    (b"icp6", 64),
    (b"ic12", 64),   # 32x32@2x
    (b"ic07", 128),
    (b"ic13", 256),  # 128x128@2x
    (b"ic08", 256),
    (b"ic14", 512),  # 256x256@2x
    (b"ic09", 512),
    (b"ic10", 1024), # 512x512@2x
]

chunks = bytearray()
for tag, sz in icns_map:
    with open(os.path.join(png_dir, f"{sz}.png"), "rb") as f:
        data = f.read()
    chunks += tag + struct.pack(">I", 8 + len(data)) + data

with open(out_icns, "wb") as f:
    f.write(b"icns" + struct.pack(">I", 8 + len(chunks)) + chunks)

# Multi-resolution Windows ICO (PNG-compressed entries)
ico_sizes = [16, 24, 32, 48, 64, 128, 256]
entries = []
for s in ico_sizes:
    with open(os.path.join(png_dir, f"{s}.png"), "rb") as f:
        entries.append((s, f.read()))

header = struct.pack("<HHH", 0, 1, len(entries))
offset = 6 + 16 * len(entries)
dir_bytes = bytearray()
img_bytes = bytearray()
for s, data in entries:
    w = 0 if s >= 256 else s
    h = 0 if s >= 256 else s
    dir_bytes += struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(data), offset)
    img_bytes += data
    offset += len(data)

with open(out_ico, "wb") as f:
    f.write(header + dir_bytes + img_bytes)
PY

echo "Generated icons:"
ls -lh "$ASSETS_DIR/AppIcon-1024.png" "$ASSETS_DIR/AppIcon.icns" "$ASSETS_DIR/app.ico"
