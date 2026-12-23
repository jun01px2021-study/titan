// A GameBanana mod's picture, or a plain drawing when it has none, when it is
// not on GameBanana's own picture host or when it doesn't load.
import { BoxIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { modPicture } from "../lib/images";
import { Picture } from "./picture";

const BLANK = (
	<span aria-hidden="true" className="dl-blank [&_svg]:size-full">
		<BoxIcon />
	</span>
);

export function ModPicture({
	alt = "",
	blank = BLANK,
	className,
	url,
}: {
	alt?: string;
	blank?: ReactNode;
	className?: string;
	url: string | null | undefined;
}) {
	const [broken, setBroken] = useState<string | null>(null);
	const src = modPicture(url);
	return src && src !== broken ? (
		<Picture
			alt={alt}
			className={className}
			loading="lazy"
			onError={() => setBroken(src)}
			referrerPolicy="no-referrer"
			src={src}
		/>
	) : (
		blank
	);
}
