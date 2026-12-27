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
@property(nonatomic,strong) id bar;
@property(nonatomic,strong) NSNumber *position;
@property(nonatomic,strong) NSNumber *restore;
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

// Look only at layout containers and scrollbars. Never request text,
// selected content, document paths or a potentially unbounded child list.
static id scrollBar(id window) {
    NSMutableArray *nodes = [NSMutableArray arrayWithObject:window];
    id bar = nil;
    NSTimeInterval deadline = NSProcessInfo.processInfo.systemUptime + 0.6;
    for (NSUInteger i = 0; i < nodes.count; i++) {
        if (NSProcessInfo.processInfo.systemUptime > deadline) return nil;
        id node = nodes[i];
        NSString *role = readAX(node, kAXRoleAttribute);
        if (!role) return nil;
        if ([role isEqual:(__bridge NSString *)kAXScrollAreaRole]) {
            if (bar) return nil;
            bar = readAX(node, kAXVerticalScrollBarAttribute);
            if (![readAX(bar, kAXRoleAttribute) isEqual:(__bridge NSString *)kAXScrollBarRole]) return nil;
            continue;
        }
        if (i && ![role isEqual:(__bridge NSString *)kAXGroupRole] &&
            ![role isEqual:(__bridge NSString *)kAXSplitGroupRole]) continue;
        AXUIElementRef ref = (__bridge AXUIElementRef)node;
        CFIndex count = 0;
        if (AXUIElementGetAttributeValueCount(ref, kAXChildrenAttribute, &count) != kAXErrorSuccess ||
            count < 0 || count > 40 - (CFIndex)nodes.count) return nil;
        if (!count) continue;
        CFArrayRef children = NULL;
        if (AXUIElementCopyAttributeValues(ref, kAXChildrenAttribute, 0, count, &children) != kAXErrorSuccess) return nil;
        [nodes addObjectsFromArray:CFBridgingRelease(children)];
    }
    Boolean writable = false;
    if (bar && AXUIElementIsAttributeSettable((__bridge AXUIElementRef)bar, kAXValueAttribute,
                                              &writable) == kAXErrorSuccess && writable) return bar;
    return nil;
}

static NSNumber *scrollPosition(id bar) {
    NSNumber *value = readAX(bar, kAXValueAttribute);
    if (![value isKindOfClass:NSNumber.class] || !isfinite(value.doubleValue) ||
        value.doubleValue < 0 || value.doubleValue > 1) return nil;
    return value;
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
    target.bar = scrollBar(window);
    target.position = scrollPosition(target.bar);
    id current = readAX(root, kAXFocusedWindowAttribute);
    if (!current || !CFEqual((__bridge CFTypeRef)current, (__bridge CFTypeRef)window) ||
        ![readAX(current, kAXTitleAttribute) isEqual:title]) return nil;
    return target;
}

static void forget(NSString *token) {
    @synchronized(AshWindowTarget.class) {
        if ([selected.token isEqualToString:token]) selected = nil;
    }
}

// Canonical window operations, shared with WindowAction in screen.rs.
enum { Raise = 1, ScrollUp, ScrollDown, Restore };

// Pure policy. Only a verified movement can create a restore-only lease.
// A different scrollbar position invalidates both kinds of lease.
bool ash_next_scroll(int action, double before, double now, double restore, double *next) {
    if (!isfinite(before) || !isfinite(now) || before < 0 || before > 1 || now < 0 || now > 1 ||
        fabs(before - now) > 0.001) return false;
    if (action == Restore) {
        if (!isfinite(restore) || restore < 0 || restore > 1 || fabs(restore - now) > 0.203) return false;
        *next = restore;
    } else {
        if (restore != -1 || (action != ScrollUp && action != ScrollDown)) return false;
        *next = fmin(1.0, fmax(0.0, now + (action == ScrollUp ? -0.2 : 0.2)));
    }
    return fabs(*next - now) >= 0.001;
}

static bool remember(AshWindowTarget *target, const char *key, bool onlyIfFree) {
    NSString *token = [NSString stringWithUTF8String:key];
    target.token = token;
    target.expires = NSDate.timeIntervalSinceReferenceDate + 45;
    @synchronized(AshWindowTarget.class) {
        if (selected && onlyIfFree) return false;
        selected = target;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 45 * NSEC_PER_SEC),
                   dispatch_get_main_queue(), ^{ forget(token); });
    return true;
}

char *ash_window_inspect(bool preview, const char *key, double *position) {
    @autoreleasepool {
        @try {
            AshWindowTarget *target = inspectWindow(preview);
            if (!target) return NULL;
            remember(target, key, false);
            *position = target.position ? target.position.doubleValue : -1;
            return strdup(target.title.UTF8String);
        } @catch (NSException *exception) {
            return NULL;
        }
    }
}

void ash_window_forget(const char *key) {
    @autoreleasepool { forget([NSString stringWithUTF8String:key]); }
}

// Fetch the confirmation text from the native lease. Calling code cannot
// substitute a document name or request an operation on a different window.
static AshWindowTarget *lookup(const char *key) {
    @synchronized(AshWindowTarget.class) {
        return selected.expires > NSDate.timeIntervalSinceReferenceDate &&
               [selected.token isEqualToString:[NSString stringWithUTF8String:key]] ? selected : nil;
    }
}

char *ash_window_describe(const char *key) {
    @autoreleasepool {
        AshWindowTarget *target = lookup(key);
        if (!target) return NULL;
        NSString *name = [target.app.bundleIdentifier isEqualToString:@"com.apple.Preview"]
            ? @"Preview" : @"TextEdit";
        return strdup([NSString stringWithFormat:@"%@ — “%@”", name, target.title].UTF8String);
    }
}

// Re-read the app's focused window after consent, then consume the lease.
// Never fall back to another window, pointer events, app activation or keys.
int ash_window_act(const char *key, int action, const char *undoKey, bool (*unlocked)(void)) {
    @autoreleasepool {
        @try {
            AshWindowTarget *old = lookup(key);
            if (!old) return 0;
            AshWindowTarget *live = inspectWindow([old.app.bundleIdentifier isEqualToString:@"com.apple.Preview"]);
            if (!live || ![old.app isEqual:live.app] || ![old.title isEqual:live.title] ||
                !CFEqual((__bridge CFTypeRef)old.window, (__bridge CFTypeRef)live.window)) return 0;
            double next = 0;
            if (action != Raise) {
                if (!old.position || !live.position ||
                    !CFEqual((__bridge CFTypeRef)old.bar, (__bridge CFTypeRef)live.bar) ||
                    !ash_next_scroll(action, old.position.doubleValue, live.position.doubleValue,
                                     old.restore ? old.restore.doubleValue : -1, &next)) return 0;
            } else if (old.restore) return 0;
            @synchronized(AshWindowTarget.class) {
                if (old != lookup(key) || !unlocked()) return 0;
                selected = nil;
            }
            if (action == Raise) {
                AXError result = AXUIElementPerformAction((__bridge AXUIElementRef)live.window, kAXRaiseAction);
                return result == kAXErrorSuccess ? 1 : -1;
            }
            AXError result = AXUIElementSetAttributeValue((__bridge AXUIElementRef)live.bar,
                kAXValueAttribute, (__bridge CFTypeRef)@(next));
            if (result != kAXErrorSuccess) return -1;
            NSNumber *after = scrollPosition(live.bar);
            if (!after || fabs(after.doubleValue - next) > 0.001) return -1;
            if (action == Restore) return 3;
            live.restore = live.position;
            live.position = after;
            return unlocked() && remember(live, undoKey, true) ? 2 : -1;
        } @catch (NSException *exception) {
            return -1;
        }
    }
}
