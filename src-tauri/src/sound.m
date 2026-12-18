#import <Foundation/Foundation.h>
#import <SoundAnalysis/SoundAnalysis.h>

API_AVAILABLE(macos(12.0))
@interface TakeObserver : NSObject <SNResultsObserving>
@property(nonatomic, strong) NSMutableDictionary<NSString *, NSNumber *> *scores;
@property(nonatomic) NSUInteger windows;
@property(nonatomic) BOOL failed;
@end

@implementation TakeObserver
- (void)request:(id<SNRequest>)request didProduceResult:(id<SNResult>)result {
    SNClassificationResult *window = (SNClassificationResult *)result;
    self.windows++;
    for (SNClassification *c in window.classifications) {
        if (c.confidence < 0.1) continue;
        self.scores[c.identifier] = @([self.scores[c.identifier] doubleValue] + c.confidence);
    }
}
- (void)request:(id<SNRequest>)request didFailWithError:(NSError *)error {
    self.failed = YES;
}
@end

// Analyze the complete file without opening a microphone or contacting a service.
char *ash_sound(const char *path) {
    @autoreleasepool {
        if (@available(macOS 12.0, *)) {
            @try {
                NSURL *url = [NSURL fileURLWithPath:[NSString stringWithUTF8String:path]];
                SNAudioFileAnalyzer *reader = [[SNAudioFileAnalyzer alloc] initWithURL:url error:nil];
                SNClassifySoundRequest *request = [[SNClassifySoundRequest alloc]
                    initWithClassifierIdentifier:SNClassifierIdentifierVersion1 error:nil];
                TakeObserver *observer = [TakeObserver new];
                observer.scores = [NSMutableDictionary dictionary];
                if (!request || ![reader addRequest:request withObserver:observer error:nil]) return NULL;
                [reader analyze];
                if (observer.failed || !observer.windows) return NULL;
                NSMutableArray *names = [NSMutableArray array];
                for (NSString *name in [[observer.scores keysSortedByValueUsingSelector:@selector(compare:)] reverseObjectEnumerator]) {
                    if ([observer.scores[name] doubleValue] / observer.windows < 0.15 || names.count == 4) break;
                    [names addObject:[name stringByReplacingOccurrencesOfString:@"_" withString:@" "]];
                }
                return strdup([names componentsJoinedByString:@", "].UTF8String);
            } @catch (NSException *exception) {
                return NULL;
            }
        }
        return NULL;
    }
}
