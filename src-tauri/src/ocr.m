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
