import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties } from "react";

import { ItemTile } from "@/components/items/item-tile";
import { qualityColor } from "@/lib/items";
import "@/blueprints.css";
import "@/blueprints-press.css";

/**
 * The small scenes of "How crafting works", one per step, each about
 * 4.5rem square (ExplainerSteps draws the tile). They follow one example
 * through the steps: three custom weapons go in, a Weapon Repair Kit comes
 * out. Decorative: the step text says it in words.
 */
const PICKED = [
	"/assets/tf/icons/backpack/weapons/w_models/w_minigun.webp",
	"/assets/tf/icons/backpack/weapons/w_models/w_rocketlauncher.webp",
	"/assets/tf/icons/backpack/weapons/w_models/w_shotgun.webp",
] as const;
const PICKED_QUALITY = "Common";
const MADE = "art/items/weapon-repair-kit.webp";
const MADE_QUALITY = "Rare";

/** An item in the site's item tile, at a scene's size. */
function Thumb({
	image,
	quality,
	size,
	className,
}: {
	image: string;
	quality: string;
	/** The side in CSS pixels. */
	size: number;
	className?: string;
}) {
	return (
		<ItemTile
			className={cn("bp-thumb", className)}
			item={{ image, itemId: null, name: "Item", quality, type: "Item" }}
			preview={false}
			size={size}
			tooltip={false}
		/>
	);
}

/** Step 1: three slots, two filled by hand or by Fill for me, one to go. */
export function FillScene() {
	return (
		<div className="ml-4 grid grid-cols-2 gap-1 pt-3">
			{PICKED.slice(0, 2).map((image) => (
				<Thumb image={image} key={image} quality={PICKED_QUALITY} size={22} />
			))}
			<span
				className="bp-scene-empty size-[1.375rem]"
				style={{ "--q": qualityColor(PICKED_QUALITY) } as CSSProperties}
			/>
		</div>
	);
}

const BARS = ["72%", "54%", "63%"];

/** Step 2: the confirm step, every item by name, and the red button. */
export function ListScene() {
	return (
		<div className="mt-2 ml-3 w-11 space-y-[3px] rounded-md bg-card p-1 pt-1.5">
			{PICKED.map((image, i) => (
				<span className="flex items-center gap-1" key={image}>
					<Thumb image={image} quality={PICKED_QUALITY} size={10} />
					<span
						className="h-1 rounded-full bg-foreground/25"
						style={{ width: BARS[i] }}
					/>
				</span>
			))}
			<span className="mt-1 block h-2 rounded-sm bg-destructive" />
		</div>
	);
}

/** Step 3: the inputs struck out, the drafting arrow, the new item. */
export function CraftScene() {
	return (
		<div className="bp bp-scene flex items-center gap-1 pt-2">
			<span className="flex flex-col gap-1">
				{PICKED.slice(0, 2).map((image, i) => (
					<span
						className="bp-strike relative"
						key={image}
						style={{ "--bp-delay": `${i * 120}ms` } as CSSProperties}
					>
						<Thumb
							className="bp-scene-gone"
							image={image}
							quality={PICKED_QUALITY}
							size={16}
						/>
					</span>
				))}
			</span>
			<span className="bp-arrow w-3.5">
				<svg aria-hidden="true" viewBox="0 0 10 8">
					<path d="M0 0 10 4 0 8z" />
				</svg>
			</span>
			<Thumb image={MADE} quality={MADE_QUALITY} size={24} />
		</div>
	);
}

/** Step 4: the new item with its tag, the same tag as on the press. */
export function SignedScene() {
	return (
		<div className="relative pt-2">
			<Thumb image={MADE} quality={MADE_QUALITY} size={36} />
			<svg
				aria-hidden="true"
				className="bp-scene-tag absolute -right-3.5 bottom-0 w-5 -rotate-12"
				viewBox="0 0 20 13"
			>
				<rect height={12} rx={2.5} width={19} x={0.5} y={0.5} />
				<circle cx={4} cy={6.5} r={1.3} />
				<path d="M8 4.5h8M8 6.5h6M8 8.5h7" />
			</svg>
		</div>
	);
}
