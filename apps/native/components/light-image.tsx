import { useState } from "react";
import { Image, type ImageProps } from "react-native";

import type { LightSource } from "@/lib/assets";

/** Draws the small copy of a picture, or the original when there is none or it does not load. */
export function LightImage({
	art,
	...props
}: Omit<ImageProps, "onError" | "source" | "src"> & { art: LightSource }) {
	const [missing, setMissing] = useState<string | null>(null);
	const small = art.small === missing ? null : art.small;
	return (
		<Image
			accessibilityIgnoresInvertColors
			{...props}
			onError={small ? () => setMissing(small) : undefined}
			source={{ uri: small ?? art.original }}
		/>
	);
}
