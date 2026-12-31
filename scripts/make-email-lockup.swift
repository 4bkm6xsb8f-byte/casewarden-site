// Draws the CaseWarden lockup — shield and wordmark together — as a PNG for use in email.
// Run from the repository root:  swift scripts/make-email-lockup.swift
//
// This exists because the wordmark has a gradient and mail cannot draw one on text. The CSS for
// gradient text is background-clip:text, which Gmail, Outlook and Yahoo all drop; the fallback is
// either a flat colour or, worse, invisible text. So the whole lockup is rendered here instead.
//
// The cost is that a blocked image takes the whole header with it, which is why the <img> carries
// alt="CaseWarden" — with images off, the reader still gets the name.
//
// Both halves come from the app rather than from taste: the shield is the favicon's path data, and
// the wordmark is SF Pro Rounded Bold filled with Theme.gradient from Sources/CaseWardenApp, the
// same treatment as the Mac app's own start screen.
import AppKit

let SCALE: CGFloat = 3          // for retina; the <img> is set to the 1x size
let SHIELD: CGFloat = 50        // shield height at 1x
let FONT_SIZE: CGFloat = 37     // wordmark at 1x
let GAP: CGFloat = 9            // between mark and name at 1x

// The favicon's viewBox is "262 226 500 572".
let minX: CGFloat = 262, minY: CGFloat = 226, artW: CGFloat = 500, artH: CGFloat = 572
let shieldBlue = NSColor(srgbRed: 0.25, green: 0.36, blue: 0.93, alpha: 1)   // Theme.accent

/// Theme.gradient: light blue at the upper left, Case Blue, then deep navy at the lower right.
let stops: [(NSColor, CGFloat)] = [
    (NSColor(srgbRed: 0.42, green: 0.53, blue: 1.00, alpha: 1), 0.00),
    (NSColor(srgbRed: 0.25, green: 0.36, blue: 0.93, alpha: 1), 0.38),
    (NSColor(srgbRed: 0.10, green: 0.15, blue: 0.46, alpha: 1), 1.00),
]

/// SF Pro Rounded, which is what .system(design: .rounded) resolves to.
func roundedBold(_ size: CGFloat) -> NSFont {
    let base = NSFont.systemFont(ofSize: size, weight: .bold)
    if let d = base.fontDescriptor.withDesign(.rounded), let f = NSFont(descriptor: d, size: size) { return f }
    return base
}

let font = roundedBold(FONT_SIZE * SCALE)
let line = CTLineCreateWithAttributedString(
    NSAttributedString(string: "CaseWarden", attributes: [.font: font]) as CFAttributedString)
let textWidth = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))

let shieldH = SHIELD * SCALE
let shieldW = artW / artH * shieldH
let W = Int((shieldW + GAP * SCALE + textWidth).rounded(.up))
let H = Int(shieldH.rounded(.up))

let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: W, pixelsHigh: H, bitsPerSample: 8,
                           samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                           colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
let ctx = NSGraphicsContext.current!.cgContext

// --- The shield. SVG's y runs downward and CoreGraphics' upward, so d is negative.
let s = shieldH / artH
let t = CGAffineTransform(a: s, b: 0, c: 0, d: -s, tx: -s * minX, ty: shieldH + s * minY)
let shield = CGMutablePath()
shield.move(to: CGPoint(x: 322, y: 340), transform: t)
shield.addQuadCurve(to: CGPoint(x: 512, y: 276), control: CGPoint(x: 432, y: 328), transform: t)
shield.addQuadCurve(to: CGPoint(x: 702, y: 340), control: CGPoint(x: 592, y: 328), transform: t)
shield.addLine(to: CGPoint(x: 702, y: 500), transform: t)
shield.addCurve(to: CGPoint(x: 512, y: 748), control1: CGPoint(x: 702, y: 624), control2: CGPoint(x: 612, y: 706), transform: t)
shield.addCurve(to: CGPoint(x: 322, y: 500), control1: CGPoint(x: 412, y: 706), control2: CGPoint(x: 322, y: 624), transform: t)
shield.closeSubpath()
ctx.addPath(shield)
ctx.setFillColor(shieldBlue.cgColor)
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

// --- The wordmark, as glyph outlines so a gradient can be clipped to them.
let glyphs = CGMutablePath()
let runs = CTLineGetGlyphRuns(line) as! [CTRun]
for run in runs {
    let count = CTRunGetGlyphCount(run)
    var gs = [CGGlyph](repeating: 0, count: count)
    var ps = [CGPoint](repeating: .zero, count: count)
    CTRunGetGlyphs(run, CFRangeMake(0, count), &gs)
    CTRunGetPositions(run, CFRangeMake(0, count), &ps)
    let f = (CTRunGetAttributes(run) as! [NSAttributedString.Key: Any])[.font] as! CTFont
    for i in 0..<count {
        guard let gp = CTFontCreatePathForGlyph(f, gs[i], nil) else { continue }
        glyphs.addPath(gp, transform: CGAffineTransform(translationX: ps[i].x, y: ps[i].y))
    }
}
// Optically centre the name against the shield using cap height, not the full line box: descenders
// would otherwise drag the whole word downwards.
let box = glyphs.boundingBox
let textX = shieldW + GAP * SCALE
let textY = (shieldH - box.height) / 2 - box.minY
ctx.saveGState()
ctx.translateBy(x: textX, y: textY)
ctx.addPath(glyphs)
ctx.clip()
let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                   colors: stops.map { $0.0.cgColor } as CFArray,
                   locations: stops.map { $0.1 })!
// topLeading to bottomTrailing, across the word's own box.
ctx.drawLinearGradient(g, start: CGPoint(x: box.minX, y: box.maxY),
                       end: CGPoint(x: box.maxX, y: box.minY), options: [])
ctx.restoreGState()

NSGraphicsContext.restoreGraphicsState()
let out = URL(fileURLWithPath: FileManager.default.currentDirectoryPath).appendingPathComponent("img")
try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
try! rep.representation(using: .png, properties: [:])!.write(to: out.appendingPathComponent("email-lockup.png"))
print("img/email-lockup.png  \(W)x\(H) at \(Int(SCALE))x")
print("DISPLAY \(Int((CGFloat(W) / SCALE).rounded())) \(Int((CGFloat(H) / SCALE).rounded()))")
