import { Image, Text, View } from "react-native";

import { assetUrl } from "@/lib/api";
import { formatNumber, formatNumberFull } from "@/lib/format";

/** The site's gem art, sized to the text beside it. */
export function GemIcon() {
	const src = assetUrl("/art/currency/gems-96.webp");
	return src ? (
		<Image
			accessibilityIgnoresInvertColors
			accessible={false}
			resizeMode="contain"
			source={{ uri: src }}
			style={{ height: 16, width: 16 }}
		/>
	) : null;
}

/** An amount of gems as the gem and the number; read out as "3 gems". */
export function GemAmount({ amount }: { amount: number }) {
	return (
		<View
			accessibilityLabel={`${formatNumberFull(amount)} ${amount === 1 ? "gem" : "gems"}`}
			accessible
			className="flex-row items-center gap-1"
		>
			<GemIcon />
			<Text className="text-muted text-xs">{formatNumber(amount)}</Text>
		</View>
	);
}
