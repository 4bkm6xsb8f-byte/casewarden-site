// Draws the CaseWarden mark as a PNG for use in email.
// Run from the repository root:  swift scripts/make-email-logo.swift
//
// Mail clients do not render inline SVG — Gmail strips it and Outlook will not draw it — so the
// mark that the site carries as an SVG favicon has to exist as a raster file for mail to use.
// The geometry below is the favicon's path data, unchanged, so the two cannot drift apart.
//
// Written at 3x so it stays sharp on a retina display at its 40pt box. Transparent background:
// the header sits on white in light mode and near-black in dark, and a baked-in white square
// would show as a slab in dark mode.
import AppKit

// The favicon's viewBox is "262 226 500 572".
let minX: CGFloat = 262, minY: CGFloat = 226, artW: CGFloat = 500, artH: CGFloat = 572
let brand = NSColor(srgbRed: 0x40 / 255.0, green: 0x5C / 255.0, blue: 0xED / 255.0, alpha: 1)

func draw(side: Int) -> Data {
    let H = CGFloat(side)
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side,
                               bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                               colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let ctx = NSGraphicsContext.current!.cgContext

    // Fit the art by height and centre it. SVG's y runs downward and CoreGraphics' runs upward,
    // so d is negative and ty carries the flip.
    let s = H / artH
    let xOff = (H - artW * s) / 2
    let t = CGAffineTransform(a: s, b: 0, c: 0, d: -s, tx: xOff - s * minX, ty: H + s * minY)

    let shield = CGMutablePath()
    shield.move(to: CGPoint(x: 322, y: 340), transform: t)
    shield.addQuadCurve(to: CGPoint(x: 512, y: 276), control: CGPoint(x: 432, y: 328), transform: t)
    shield.addQuadCurve(to: CGPoint(x: 702, y: 340), control: CGPoint(x: 592, y: 328), transform: t)
    shield.addLine(to: CGPoint(x: 702, y: 500), transform: t)
    shield.addCurve(to: CGPoint(x: 512, y: 748), control1: CGPoint(x: 702, y: 624), control2: CGPoint(x: 612, y: 706), transform: t)
    shield.addCurve(to: CGPoint(x: 322, y: 500), control1: CGPoint(x: 412, y: 706), control2: CGPoint(x: 322, y: 624), transform: t)
    shield.closeSubpath()
    ctx.addPath(shield)
    ctx.setFillColor(brand.cgColor)
    ctx.fillPath()

    ctx.saveGState()
    ctx.concatenate(t)
    ctx.setStrokeColor(NSColor.white.cgColor)
    ctx.setLineCap(.round)
    ctx.setLineWidth(34)
    ctx.strokeEllipse(in: CGRect(x: 494 - 80, y: 476 - 80, width: 160, height: 160))
    ctx.setLineWidth(38)
    ctx.move(to: CGPoint(x: 556, y: 538))
    ctx.addLine(to: CGPoint(x: 612, y: 594))
    ctx.strokePath()
    ctx.restoreGState()

    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])!
}

let out = URL(fileURLWithPath: FileManager.default.currentDirectoryPath).appendingPathComponent("img")
try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
for (name, side) in [("email-logo.png", 120)] {
    let url = out.appendingPathComponent(name)
    try! draw(side: side).write(to: url)
    print("\(url.path)  \(side)x\(side)")
}
