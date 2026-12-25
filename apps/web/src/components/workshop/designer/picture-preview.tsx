/**
 * The previews of the kinds that are one picture (#1630): a trail behind a
 * running player and an emote over a head, in the scene the shop uses for
 * them, and a badge as the Featured Items card of a profile shows it.
 */
import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

// The game's scene: only once there is a picture to show in it.
const SpritePreview = dynamic(
	() =>
		import("@/components/items/preview/sprite-preview").then(
			(m) => m.SpritePreview
		),
	{ loading: () => <Skeleton className="aspect-video" />, ssr: false }
);

/** Places next to the badge on the sample profile. */
const PLACES = ["second", "third", "fourth"] as const;

function NoPicture() {
	return (
		<p className="rounded-xl bg-tint px-3 py-4 text-muted-foreground text-sm">
			There is no picture yet.
		</p>
	);
}

export function SpritePicturePreview({
	kind,
	picture,
}: {
	kind: "emote" | "trail";
	/** Address of the picture; "" without one. */
	picture: string;
}) {
	return picture ? (
		<SpritePreview kind={kind} name={`this ${kind}`} sprite={picture} />
	) : (
		<NoPicture />
	);
}

export function BadgePreview({
	name,
	picture,
}: {
	name: string;
	/** Address of the picture; "" without one. */
	picture: string;
}) {
	if (!picture) {
		return <NoPicture />;
	}
	return (
		<figure className="space-y-3 rounded-xl bg-tint p-4">
			<figcaption className="font-medium text-sm">
				Featured Items of {name}
			</figcaption>
			<div className="grid grid-cols-4 gap-1.5">
				<span className="grid size-14 place-items-center rounded-lg bg-card p-1">
					{/* biome-ignore lint/performance/noImgElement: an upload of the player (no next/image loader) */}
					<img
						alt="The badge"
						className="size-full object-contain"
						height={56}
						src={picture}
						width={56}
					/>
				</span>
				{PLACES.map((place) => (
					<span
						aria-hidden
						className="size-14 rounded-lg bg-card opacity-60"
						key={place}
					/>
				))}
			</div>
			<p className="text-muted-foreground text-xs">
				At the size a profile shows it. Small details are hard to see.
			</p>
		</figure>
	);
}
