#import <Vision/Vision.h>
#import <Foundation/Foundation.h>

// Returns an owned UTF-8 string. A null result indicates recognition failed.
char *ash_read_text(const unsigned char *bytes, size_t length) {
    @autoreleasepool {
        if (@available(macOS 10.15, *)) {
            @try {
                NSData *data = [NSData dataWithBytes:bytes length:length];
                VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithData:data options:@{}];
                VNRecognizeTextRequest *request = [[VNRecognizeTextRequest alloc] init];
                request.recognitionLevel = VNRequestTextRecognitionLevelAccurate;
                request.usesLanguageCorrection = NO;
                if (@available(macOS 13.0, *)) request.automaticallyDetectsLanguage = YES;
                if (![handler performRequests:@[request] error:nil]) return NULL;
                NSMutableArray *lines = [NSMutableArray array];
                for (VNRecognizedTextObservation *line in request.results) {
                    NSString *text = [line topCandidates:1].firstObject.string;
                    if (text) [lines addObject:text];
                }
                return strdup([lines componentsJoinedByString:@"\n"].UTF8String);
            } @catch (NSException *exception) {
                return NULL;
            }
        }
        return NULL;
    }
}

#import <CoreImage/CoreImage.h>
char *ash_cutout(const unsigned char *bytes, size_t length) {
    @autoreleasepool {
        if (@available(macOS 14.0, *)) {
            CVPixelBufferRef buffer = NULL;
            @try {
                NSData *source = [NSData dataWithBytes:bytes length:length];
                VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithData:source options:@{}];
                VNGenerateForegroundInstanceMaskRequest *request = [VNGenerateForegroundInstanceMaskRequest new];
                if (![handler performRequests:@[request] error:NULL]) return NULL;
                VNInstanceMaskObservation *mask = request.results.firstObject;
                if (!mask.allInstances.count) return NULL;
                buffer = [mask generateMaskedImageOfInstances:mask.allInstances fromRequestHandler:handler croppedToInstancesExtent:NO error:NULL];
                if (!buffer) return NULL;
                CIImage *image = [CIImage imageWithCVPixelBuffer:buffer];
                CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
                NSData *png = [[CIContext context] PNGRepresentationOfImage:image format:kCIFormatRGBA8 colorSpace:space options:@{}];
                CGColorSpaceRelease(space);
                return png.length ? strdup([png base64EncodedStringWithOptions:0].UTF8String) : NULL;
            } @catch (NSException *exception) {
                return NULL;
            } @finally {
                if (buffer) CVPixelBufferRelease(buffer);
            }
        }
        return NULL;
    }
}
