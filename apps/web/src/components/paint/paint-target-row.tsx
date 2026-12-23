"use client";

import { plainText } from "@hype/contracts/colour-codes";
import type { InventoryRow } from "@hype/contracts/inventory";
import { paintName, shownColourSpec } from "@hype/contracts/item-paint";
import { isTitleItemType } from "@hype/contracts/player-titles";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";

import { ItemImg, itemFrame } from "@/components/items/item-image";
import { qualityColor } from "@/lib/items";

import { shownWords } from "./paint-look";
import { PaintSwatch } from "./paint-swatch";

/**
 * One name tag or title in the Paint Can picker: its tag art (painted with
 * the can's paint while it is the chosen one, so the pick shows at a
 * glance), its words, and the paint it already has.
 */
export function PaintTargetRow({
	row,
	spec,
	active,
	onPick,
}: {
	row: InventoryRow;
	/** The paint being applied. */
	spec: string;
	active: boolean;
	onPick: () => void;
}) {
	const words = shownWords(row.name);
	return (
		<button
			aria-pressed={active}
			className={cn(
				"flex w-full items-center gap-3 rounded-lg p-1.5 pe-3 text-start outline-none transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring",
				active && "bg-muted shadow-[inset_0_0_0_1.5px_var(--brand)]"
			)}
			onClick={onPick}
			type="button"
		>
			<span
				className="item-frame flex size-12 shrink-0 items-center justify-center p-1"
				{...itemFrame(row.quality)}
			>
				<ItemImg
					alt={plainText(row.name)}
					effect={{
						fn: active && spec ? spec : shownColourSpec(row),
						type: row.type,
					}}
					image={row.image}
					preview={false}
					quality={row.quality}
					size={48}
				/>
			</span>
			<span className="grid min-w-0 flex-1 gap-0.5">
				<span className="truncate font-medium text-sm">{words}</span>
				<span className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
					<span style={{ color: qualityColor(row.quality) }}>
						{row.quality}
					</span>
					<span aria-hidden>·</span>
					<span>{isTitleItemType(row.type) ? "Title" : "Name tag"}</span>
					{row.paint ? (
						<>
							<span aria-hidden>·</span>
							<PaintSwatch className="size-3" spec={row.paint.spec} />
							<span className="truncate">{paintName(row.paint)}</span>
						</>
					) : null}
				</span>
			</span>
			{active ? (
				<CheckIcon aria-hidden className="size-4 shrink-0 text-brand-text" />
			) : null}
		</button>
	);
}
