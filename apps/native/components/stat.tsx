import { cn } from "heroui-native/utils";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

/** A figure in a box: its label, and the value with an icon before it. */
export function Stat({
	className,
	exact,
	icon,
	label,
	value,
}: {
	className?: string;
	/** The exact value read out when `value` is shortened ("12.3K"). */
	exact?: string;
	/** Drawn before the value, such as the icon of its currency. */
	icon?: ReactNode;
	label: string;
	value: string;
}) {
	return (
		<View
			accessibilityLabel={`${label}, ${exact ?? value}`}
			accessible
			className={cn(
				"flex-1 rounded-lg border border-border bg-surface p-3",
				className
			)}
		>
			<Text className="text-muted text-xs">{label}</Text>
			<View className="mt-1 flex-row items-center gap-1.5">
				{icon}
				<Text
					adjustsFontSizeToFit
					className="shrink font-semibold text-foreground text-lg tabular-nums"
					minimumFontScale={0.7}
					numberOfLines={1}
				>
					{value}
				</Text>
			</View>
		</View>
	);
}
