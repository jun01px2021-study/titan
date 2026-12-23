import {
	type DeathRagdollLook,
	deathRagdollImage,
} from "@hype/contracts/death-ragdolls";

/** The picture of one Death Ragdoll look, as its shop tile has it. */
export function RagdollPicture({
	alt = "",
	className,
	lazy = false,
	look,
	size = 160,
}: {
	alt?: string;
	className: string;
	lazy?: boolean;
	look: DeathRagdollLook;
	size?: number;
}) {
	return (
		// biome-ignore lint/performance/noImgElement: shop pictures are static files from /assets (no next/image loader)
		<img
			alt={alt}
			className={className}
			height={size}
			loading={lazy ? "lazy" : undefined}
			src={`/${deathRagdollImage(look)}`}
			width={size}
		/>
	);
}
