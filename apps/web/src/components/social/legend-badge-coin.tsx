import { MedalIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { legendFace } from "@/components/legends/legend-face";
import "@/achievements.css";

const METALS = ["bronze", "silver", "gold"] as const;

/**
 * A Legend's badge as a struck coin in the metal of its tier, with the
 * Legend's own face on it (the site's render of their TF2 loadout). A Legend
 * without a picture gets the plain medal.
 */
export function LegendBadgeCoin({
	name,
	tier,
}: {
	name: string;
	/** 0 Bronze, 1 Silver, 2 Gold. */
	tier: number;
}) {
	const face = legendFace(name);
	return (
		<span
			aria-hidden="true"
			className="ach-coin"
			data-tier={METALS[tier] ?? METALS[0]}
			style={{ "--s": "40px" } as CSSProperties}
		>
			<span className="ach-coin-face">
				{face ? (
					// biome-ignore lint/performance/noImgElement: a small cut-out, already sized.
					<img
						alt=""
						decoding="async"
						height={40}
						loading="lazy"
						src={face}
						width={40}
					/>
				) : (
					<MedalIcon className="size-1/2" />
				)}
			</span>
		</span>
	);
}
