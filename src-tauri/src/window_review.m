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
