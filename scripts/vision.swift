import Foundation
import Vision
import CoreImage
import ImageIO

// Read PNG from stdin. Write one JSON response to stdout without keeping source files.
struct VisionFailure: LocalizedError {
    var errorDescription: String? { "Kein Motiv erkannt oder ungültiges Bild." }
}
func run() throws -> [String: Any] {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard let src = CGImageSourceCreateWithData(data as CFData, nil),
          let image = CGImageSourceCreateImageAtIndex(src, 0, nil),
          image.width * image.height <= 25_000_000 else { throw VisionFailure() }
    let handler = VNImageRequestHandler(cgImage: image, options: [:])
    if CommandLine.arguments.last == "ocr" {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        request.recognitionLanguages = ["de-DE","en-US"]
        try handler.perform([request])
        let lines: [[String:Any]] = (request.results ?? []).compactMap { o in
            guard let t = o.topCandidates(1).first else { return nil }
            let r = o.boundingBox
            return ["text":t.string, "x":r.minX, "y":1-r.maxY, "width":r.width, "height":r.height]
        }
        return ["lines":lines]
    }
    if #available(macOS 14, *) {
        let request = VNGenerateForegroundInstanceMaskRequest()
        try handler.perform([request])
        guard let result = request.results?.first, !result.allInstances.isEmpty else { throw VisionFailure() }
        let mask = try result.generateScaledMaskForImage(forInstances: result.allInstances, from: handler)
        let ci = CIImage(cvPixelBuffer: mask)
        guard let png = CIContext().pngRepresentation(of: ci, format: .RGBA8,
          colorSpace: CGColorSpaceCreateDeviceRGB()) else { throw VisionFailure() }
        return ["mask":png.base64EncodedString()]
    }
    throw VisionFailure()
}
do {
    FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: run()))
} catch {
    FileHandle.standardError.write(Data(error.localizedDescription.utf8))
    exit(1)
}
