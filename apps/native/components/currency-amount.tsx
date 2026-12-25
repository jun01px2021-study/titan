import { cn } from "heroui-native/utils";
import { Image, Text, View } from "react-native";

import { assetUrl } from "@/lib/api";
import {
	formatCredits,
	formatCreditsFull,
	formatNumber,
	formatNumberFull,
} from "@/lib/format";

export type Currency = "credits" | "gems" | "luckycoins" | "tickets";

const NAMES: Record<Exclude<Currency, "credits">, string> = {
	gems: "gem",
	luckycoins: "lucky coin",
	tickets: "reward ticket",
};

/** An amount in words, for screen readers: "$4.50 credits", "1 gem". */
function currencyWords(currency: Currency, amount: number): string {
	if (currency === "credits") {
		return `${formatCreditsFull(amount)} credits`;
	}
	return `${formatNumberFull(amount)} ${NAMES[currency]}${amount === 1 ? "" : "s"}`;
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
			// The site sends these icons without a cache time, so iOS would ask again each time.
			source={{ cache: "force-cache", uri: src }}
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
