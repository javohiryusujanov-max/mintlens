// Optional macOS editorial tool. It encodes actual UI captures as a silent captioned
// walkthrough; it is not a dependency of the Node agent, UI or static demo build.
import Foundation
import AppKit
import AVFoundation
import CoreVideo
import ImageIO

struct Scene: Decodable { let image: String; let seconds: Int; let title: String; let caption: String }
struct Story: Decodable { let scenes: [Scene] }
func require(_ condition: Bool, _ message: String) throws {
    if !condition { throw NSError(domain: "MintLensDemo", code: 1, userInfo: [NSLocalizedDescriptionKey: message]) }
}
let args = CommandLine.arguments
try require(args.count == 3, "Usage: swift scripts/render-demo.swift <storyboard.json> <output.mp4>")
let storyURL = URL(fileURLWithPath: args[1]).standardizedFileURL
let story = try JSONDecoder().decode(Story.self, from: Data(contentsOf: storyURL))
let duration = story.scenes.reduce(0) { $0 + $1.seconds }
try require(!story.scenes.isEmpty && duration > 0 && duration <= 180, "Keep the walkthrough between one second and three minutes.")
let output = URL(fileURLWithPath: args[2]).standardizedFileURL
try FileManager.default.createDirectory(at: output.deletingLastPathComponent(), withIntermediateDirectories: true)
try require(!FileManager.default.fileExists(atPath: output.path), "Output already exists. Choose a new filename to preserve the previous version.")
let width = 900, height = 1200, fps: Int32 = 2
let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
    AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 400_000, AVVideoExpectedSourceFrameRateKey: fps]
])
input.expectsMediaDataInRealTime = false
let attributes: [String: Any] = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB,
    kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
    kCVPixelBufferCGImageCompatibilityKey as String: true, kCVPixelBufferCGBitmapContextCompatibilityKey as String: true]
// This compatibility API works across the macOS versions supported by the optional tool.
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: attributes)
try require(writer.canAdd(input), "Video input is unavailable."); writer.add(input)
if !writer.startWriting() {
    let error = writer.error as NSError?
    let underlying = error?.userInfo[NSUnderlyingErrorKey] as? NSError
    FileHandle.standardError.write(Data("Video writer could not start (\(error?.domain ?? "unknown") \(error?.code ?? 0), underlying \(underlying?.domain ?? "none") \(underlying?.code ?? 0)).\n".utf8))
    exit(1)
}
writer.startSession(atSourceTime: .zero)
var frame: Int64 = 0
for (index, scene) in story.scenes.enumerated() {
    let imageURL = storyURL.deletingLastPathComponent().appendingPathComponent(scene.image).standardizedFileURL
    try require(imageURL.path.hasPrefix(storyURL.deletingLastPathComponent().path + "/"), "Use captures inside the storyboard directory.")
    guard let source = CGImageSourceCreateWithURL(imageURL as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { throw NSError(domain: "MintLensDemo", code: 2, userInfo: [NSLocalizedDescriptionKey: "A UI capture is missing."]) }
    var pixel: CVPixelBuffer?
    try require(CVPixelBufferCreate(kCFAllocatorDefault, width, height, kCVPixelFormatType_32ARGB, attributes as CFDictionary, &pixel) == kCVReturnSuccess, "Could not create a video frame.")
    let buffer = pixel!; CVPixelBufferLockBaseAddress(buffer, [])
    guard let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height, bitsPerComponent: 8,
        bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue) else { fatalError("Frame context unavailable") }
    context.setFillColor(CGColor(red: 0.078, green: 0.173, blue: 0.263, alpha: 1)); context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    let target = CGRect(x: 24, y: 174, width: 852, height: 896)
    let scale = min(target.width / CGFloat(image.width), target.height / CGFloat(image.height))
    let size = CGSize(width: CGFloat(image.width) * scale, height: CGFloat(image.height) * scale)
    context.interpolationQuality = .high
    context.draw(image, in: CGRect(x: target.midX - size.width / 2, y: target.midY - size.height / 2, width: size.width, height: size.height))
    NSGraphicsContext.saveGraphicsState(); NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
    func text(_ value: String, _ rect: CGRect, _ size: CGFloat, _ color: NSColor, _ weight: NSFont.Weight = .regular) {
        let style = NSMutableParagraphStyle(); style.lineSpacing = 4
        (value as NSString).draw(in: rect, withAttributes: [.font: NSFont.systemFont(ofSize: size, weight: weight), .foregroundColor: color, .paragraphStyle: style])
    }
    text("MintLens", CGRect(x: 26, y: 1124, width: 848, height: 48), 34, .white, .semibold)
    text("Powered by CoinGecko", CGRect(x: 570, y: 1137, width: 304, height: 32), 18, .white, .medium)
    text("coingecko.com/en/api", CGRect(x: 570, y: 1110, width: 304, height: 24), 14, NSColor(white: 0.86, alpha: 1))
    text("RECORDED CASES · 7 DEC 2026 / UI · 8 DEC 2026", CGRect(x: 26, y: 1080, width: 848, height: 35), 16, NSColor(red: 0.66, green: 0.9, blue: 0.82, alpha: 1), .medium)
    text(scene.title, CGRect(x: 26, y: 114, width: 848, height: 42), 24, .white, .semibold)
    text(scene.caption, CGRect(x: 26, y: 18, width: 848, height: 92), 20, NSColor(white: 0.86, alpha: 1))
    NSGraphicsContext.restoreGraphicsState(); CVPixelBufferUnlockBaseAddress(buffer, [])
    for _ in 0..<(scene.seconds * Int(fps)) {
        while !input.isReadyForMoreMediaData { try require(writer.status != .failed, "Video encoding failed."); Thread.sleep(forTimeInterval: 0.005) }
        try require(adaptor.append(buffer, withPresentationTime: CMTime(value: frame, timescale: fps)), "Could not append a frame."); frame += 1
    }
    print("Encoded scene \(index + 1)/\(story.scenes.count)")
}
writer.endSession(atSourceTime: CMTime(value: frame, timescale: fps)); input.markAsFinished()
await writer.finishWriting()
try require(writer.status == .completed, "The MP4 did not finish.")
let asset = AVURLAsset(url: output)
let actualDuration = try await asset.load(.duration)
try require(abs(CMTimeGetSeconds(actualDuration) - Double(duration)) < 0.2, "Encoded duration did not match the storyboard.")
print("Saved \(duration)-second captioned walkthrough: \(output.path)")
