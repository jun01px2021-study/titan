import { useHeaderHeight } from "expo-router/react-navigation";
import type { ReactNode } from "react";
import { Platform } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";

const ANDROID = Platform.OS === "android";

/**
 * A screen under the stack's header that ends above the open keyboard.
 *
 * On Android `automaticOffset` measures the screen once, often before the
 * header has pushed it down: the text box then stayed behind the keyboard by
 * the header's height (#2464).
 */
export function KeyboardScreen({ children }: { children: ReactNode }) {
	const headerHeight = useHeaderHeight();
	return (
		<KeyboardAvoidingView
			automaticOffset={!ANDROID}
			behavior="padding"
			keyboardVerticalOffset={ANDROID ? headerHeight : 0}
			style={{ flex: 1 }}
		>
			{children}
		</KeyboardAvoidingView>
	);
}
