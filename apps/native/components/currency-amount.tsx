import { cn } from "heroui-native";
import { Image, Text, View } from "react-native";

import { assetUrl } from "@/lib/api";
import {
	formatCredits,
	formatCreditsFull,
	formatNumber,
	formatNumberFull,
} from "@/lib/format";

export type Currency = "credits" | "gems" | "luckycoins";

/** An amount in words, for screen readers: "$4.50 credits", "1 gem". */
function currencyWords(currency: Currency, amount: number): string {
	if (currency === "credits") {
		return `${formatCreditsFull(amount)} credits`;
	}
	const name = currency === "gems" ? "gem" : "lucky coin";
	return `${formatNumberFull(amount)} ${name}${amount === 1 ? "" : "s"}`;
}

/** The site's art of a currency, sized to the text beside it. */
export function CurrencyIcon({
	currency,
	size = 16,
}: {
	currency: Currency;
	size?: number;
}) {
	const src = assetUrl(`/art/currency/${currency}-96.webp`);
	return src ? (
		<Image
			accessibilityIgnoresInvertColors
			accessible={false}
			resizeMode="contain"
			source={{ uri: src }}
			style={{ height: size, width: size }}
		/>
	) : null;
}

/**
 * A currency amount as the icon and the number; read out as "3 gems". Credits
 * take integer cents.
 */
export function CurrencyAmount({
	amount,
	className,
	currency,
	size,
}: {
	amount: number;
	/** Classes of the number. */
	className?: string;
	currency: Currency;
	/** Width of the icon in points. */
	size?: number;
}) {
	return (
		<View
			accessibilityLabel={currencyWords(currency, amount)}
			accessible
			className="flex-row items-center gap-1"
		>
			<CurrencyIcon currency={currency} size={size} />
			<Text className={cn("text-muted text-xs tabular-nums", className)}>
				{currency === "credits" ? formatCredits(amount) : formatNumber(amount)}
			</Text>
		</View>
	);
}
