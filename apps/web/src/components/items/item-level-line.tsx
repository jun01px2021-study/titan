// How far a copy is inside its level (#300): "1,200 of 3,450 XP to level 13"
// with a bar under it, as the wear of a weapon shows it. Used by the item
// page, the item window and the hover card, through ItemDetailsBlock. The bar
// takes the colour of the text around it, so it reads on every background.
import { ITEM_MAX_LEVEL, itemXpForLevel } from "@hype/contracts/item-xp";
import { itemXpLine } from "@hype/contracts/item-xp-rules";
import { cn } from "@hype/ui/lib/utils";

/** What the item window says under the bar. */
export const ITEM_LEVEL_HINT = "It gains levels while it is worn in the game.";

export function ItemLevelLine({
	className,
	hint = false,
	level,
	xp,
}: {
	className?: string;
	/** Say how it gains levels. */
	hint?: boolean;
	level: number;
	xp: number;
}) {
	const most = level >= ITEM_MAX_LEVEL;
	const needed = itemXpForLevel(level);
	const text = itemXpLine({ level, xp });
	return (
		<span className={cn("flex flex-col gap-1 tabular-nums", className)}>
			<span>{text}</span>
			{most ? null : (
				// biome-ignore lint/a11y/useSemanticElements: <meter> looks different in every browser and cannot take the text's colour
				<span
					aria-label="Level progress"
					aria-valuemax={needed}
					aria-valuemin={0}
					aria-valuenow={xp}
					aria-valuetext={text}
					className="flex h-1 w-full overflow-hidden rounded-full bg-current/25"
					role="meter"
				>
					<span
						className="block h-full rounded-full bg-current"
						style={{
							width: `${Math.min(100, Math.floor((xp * 100) / needed))}%`,
						}}
					/>
				</span>
			)}
			{hint && !most ? (
				<span className="text-muted-foreground">{ITEM_LEVEL_HINT}</span>
			) : null}
		</span>
	);
}
