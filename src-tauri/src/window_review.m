#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>

// Only the explicit permission button sets prompt. Querying availability
// neither prompts for access nor enumerates applications or windows.
bool ash_window_access(bool prompt) {
    @autoreleasepool {
        if (!prompt) return AXIsProcessTrusted();
        NSDictionary *options = @{(__bridge NSString *)kAXTrustedCheckOptionPrompt: @YES};
        return AXIsProcessTrustedWithOptions((__bridge CFDictionaryRef)options);
    }
}

// Retain the actual Accessibility element, not just its app name, title
// or PID. There can be only one current selection. Forget it on timeout.
@interface AshWindowTarget : NSObject
@property(nonatomic,strong) NSRunningApplication *app;
@property(nonatomic,strong) id window;
@property(nonatomic,copy) NSString *title;
@property(nonatomic,copy) NSString *token;
@property(nonatomic) NSTimeInterval expires;
@end
@implementation AshWindowTarget
@end
static AshWindowTarget *selected;

static id readAX(id element, CFStringRef name) {
    if (!element) return nil;
    CFTypeRef value = NULL;
    AXUIElementRef ref = (__bridge AXUIElementRef)element;
    if (CFGetTypeID(ref) != AXUIElementGetTypeID()) return nil;
    AXUIElementSetMessagingTimeout(ref, 0.25f);
    if (AXUIElementCopyAttributeValue(ref, name, &value) != kAXErrorSuccess) return nil;
    return CFBridgingRelease(value);
}

static AshWindowTarget *inspectWindow(bool preview) {
    if (!AXIsProcessTrusted()) return nil;
    NSString *bundle = preview ? @"com.apple.Preview" : @"com.apple.TextEdit";
    NSString *binary = preview ? @"/System/Applications/Preview.app/Contents/MacOS/Preview"
                               : @"/System/Applications/TextEdit.app/Contents/MacOS/TextEdit";
    NSArray *matches = [NSRunningApplication runningApplicationsWithBundleIdentifier:bundle];
    if (matches.count != 1) return nil;
    NSRunningApplication *app = matches.firstObject;
    if (app.terminated || app.hidden || app.processIdentifier <= 0 ||
        ![app.executableURL.path isEqualToString:binary]) return nil;
    id root = CFBridgingRelease(AXUIElementCreateApplication(app.processIdentifier));
    id window = readAX(root, kAXFocusedWindowAttribute);
    if (![readAX(window,kAXSubroleAttribute) isEqual:(__bridge NSString *)kAXStandardWindowSubrole] ||
        ![readAX(window,kAXMinimizedAttribute) isEqual:@NO] ||
        ![readAX(window,kAXModalAttribute) isEqual:@NO]) return nil;
    NSString *title = readAX(window, kAXTitleAttribute);
    if (![title isKindOfClass:NSString.class] || !title.length || title.length > 200 ||
        [title rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location != NSNotFound ||
        [title rangeOfCharacterFromSet:NSCharacterSet.newlineCharacterSet].location != NSNotFound) return nil;
    AshWindowTarget *target = [AshWindowTarget new];
    target.app = app;
    target.window = window;
    target.title = title;
    return target;
}

static void forget(NSString *token) {
    @synchronized(AshWindowTarget.class) {
        if ([selected.token isEqualToString:token]) selected = nil;
    }
}

char *ash_window_inspect(bool preview, const char *key) {
    @autoreleasepool {
        @try {
            AshWindowTarget *target = inspectWindow(preview);
            if (!target) return NULL;
            NSString *token = [NSString stringWithUTF8String:key];
            target.token = token;
            target.expires = NSDate.timeIntervalSinceReferenceDate + 45;
            @synchronized(AshWindowTarget.class) { selected = target; }
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 45 * NSEC_PER_SEC),
                           dispatch_get_main_queue(), ^{ forget(token); });
            return strdup(target.title.UTF8String);
        } @catch (NSException *exception) {
            return NULL;
        }
    }
}

void ash_window_forget(const char *key) {
    @autoreleasepool { forget([NSString stringWithUTF8String:key]); }
}
