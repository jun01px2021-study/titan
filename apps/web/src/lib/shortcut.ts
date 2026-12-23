const APPLE = /mac|iphone|ipad|ipod/i;

/** Whether a platform string is Apple's, which has ⌘ where others have Ctrl. */
export const isApple = (platform: string): boolean => APPLE.test(platform);

/** Label for the ⌘K / Ctrl K palette shortcut on a platform string. */
export function shortcutLabel(platform: string): string {
	return isApple(platform) ? "⌘K" : "Ctrl K";
}
