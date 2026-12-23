"use client";

import type { InventoryRow } from "@hype/contracts/inventory";
import {
	CUSTOM_PAINT_KEY,
	DEFAULT_CUSTOM_SPEC,
	paintName,
	parsePaintSpec,
	shownColourSpec,
} from "@hype/contracts/item-paint";
import { TITLE_ITEM_TYPE } from "@hype/contracts/player-titles";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { cn } from "@hype/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { PaintbrushIcon } from "lucide-react";
import { useState } from "react";
import { useItemView } from "@/components/commerce/use-item-view";
import {
	toastError,
	useInvalidateInventory,
} from "@/components/inventory/hooks";
import { NameTagShelf } from "@/components/name-tags/name-tag-shelf";
import { ToolTargetList } from "@/components/tool-items/tool-target-list";
import {
	type ToolTargets,
	useToolTargets,
} from "@/components/tool-items/use-tool-targets";
import { toast } from "@/lib/toast";

import { CustomPaintEditor } from "./custom-paint-editor";
import { applyPaint } from "./paint-api";
import { type CanLook, shownWords, takesPaint } from "./paint-look";
import { PaintPreview } from "./paint-preview";
import { PaintSwatch } from "./paint-swatch";

type Kind = "tag" | "title";

const CATEGORY: Record<Kind, string> = {
	tag: "Name Tag",
	title: TITLE_ITEM_TYPE,
};

const ON =
	"bg-tint aria-pressed:bg-brand aria-pressed:text-brand-foreground aria-pressed:hover:bg-brand";

/** Name tags or titles, and the copies of that kind to pick from. */
function TargetList({
	kind,
	onKind,
	tags,
	titles,
	target,
	onPick,
	spec,
}: {
	kind: Kind;
	onKind: (kind: Kind) => void;
	tags: ToolTargets;
	titles: ToolTargets;
	target: InventoryRow | null;
	onPick: (id: string) => void;
	spec: string;
}) {
	return (
		<div className="grid gap-2">
			<ToggleGroup
				aria-label="What to paint"
				onValueChange={(next) => {
					if (next[0] === "tag" || next[0] === "title") {
						onKind(next[0]);
					}
				}}
				size="sm"
				value={[kind]}
			>
				<ToggleGroupItem className={ON} value="tag">
					Name tags{tags.data ? ` (${tags.data.length})` : ""}
				</ToggleGroupItem>
				<ToggleGroupItem className={ON} value="title">
					Titles{titles.data ? ` (${titles.data.length})` : ""}
				</ToggleGroupItem>
			</ToggleGroup>
			<ToolTargetList
				markOf={(row) =>
					row.paint ? (
						<>
							<PaintSwatch className="size-3" spec={row.paint.spec} />
							<span className="truncate">{paintName(row.paint)}</span>
						</>
					) : null
				}
				onPick={onPick}
				query={kind === "tag" ? tags : titles}
				// The chosen one wears the can's paint, so the pick shows at a glance.
				specOf={(row, active) => (active && spec) || shownColourSpec(row)}
				target={target}
				words={kind === "tag" ? "name tags" : "titles"}
			/>
		</div>
	);
}

/**
 * Using a Paint Can (#1357): pick one of your name tags or titles, see it
 * painted in the game's chat beside your name, and paint it. The Custom
 * Paint Can first takes its colour or gradient (CustomPaintEditor). On a
 * phone the window is the bottom drawer every dialog is, and scrolls.
 */
export function PaintPicker({
	can,
	look,
	open,
	onOpenChange,
	onDone,
}: {
	/** The Paint Can copy being used. */
	can: InventoryRow;
	look: CanLook;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** After the paint went on (the can is gone). */
	onDone?: () => void;
}) {
	const custom = look.key === CUSTOM_PAINT_KEY;
	const [chosenKind, setKind] = useState<Kind>("tag");
	const [chosenId, setChosenId] = useState<string | null>(null);
	const [customSpec, setCustomSpec] = useState(DEFAULT_CUSTOM_SPEC);
	const invalidate = useInvalidateInventory();
	const shopItem = useItemView();
	const change = (next: boolean) => {
		if (!next) {
			shopItem.close();
		}
		onOpenChange(next);
	};
	const tags = useToolTargets({
		category: CATEGORY.tag,
		enabled: open,
		fits: takesPaint,
	});
	const titles = useToolTargets({
		category: CATEGORY.title,
		enabled: open,
		fits: takesPaint,
	});

	const noTags = tags.data?.length === 0;
	const noTitles = titles.data?.length === 0;
	// Open on the kind they own: titles only when they own no name tag.
	const kind: Kind =
		chosenKind === "tag" && noTags && !noTitles ? "title" : chosenKind;
	const rows = (kind === "tag" ? tags.data : titles.data) ?? [];
	const target = rows.find((row) => row.id === chosenId) ?? rows[0] ?? null;
	const spec = custom ? (parsePaintSpec(customSpec) ?? "") : look.spec;
	const name = custom ? paintName({ key: look.key, spec }) : look.name;

	const paint = useMutation({
		mutationFn: (row: InventoryRow) =>
			applyPaint(row.id, can.id, custom ? spec : undefined),
		onError: toastError,
		onSuccess: (_, row) => {
			toast.success(`${shownWords(row.name)} is painted ${name}.`);
			onOpenChange(false);
			onDone?.();
			invalidate();
		},
	});

	return (
		<Dialog onOpenChange={change} open={open}>
			<DialogContent className={cn("sm:max-w-lg", shopItem.contentClass)}>
				{shopItem.opened ? null : (
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2">
							<PaintSwatch className="size-5" spec={look.spec} />
							{custom ? "Custom Paint Can" : `Paint: ${look.name}`}
						</DialogTitle>
						<DialogDescription>
							Recolours one of your name tags or titles, in chat, on your
							profile and in game. Painting again changes the colour; you can
							take the paint off any time. The can is used up.
						</DialogDescription>
					</DialogHeader>
				)}
				{custom ? (
					<CustomPaintEditor onChange={setCustomSpec} value={customSpec} />
				) : null}
				{target && spec ? (
					<PaintPreview
						after={spec}
						before={shownColourSpec(target)}
						type={target.type}
						words={shownWords(target.name)}
					/>
				) : null}
				{noTags && noTitles ? (
					<NameTagShelf
						note="Press a name tag to see it and buy it here, then paint it. Your Paint Can stays in your backpack until you do."
						onOpen={shopItem.open}
						title="You do not own a name tag or title to paint yet."
					/>
				) : (
					<TargetList
						kind={kind}
						onKind={(next) => {
							setKind(next);
							setChosenId(null);
						}}
						onPick={setChosenId}
						spec={spec}
						tags={tags}
						target={target}
						titles={titles}
					/>
				)}
				{shopItem.view}
				<DialogFooter className="sm:items-center">
					{target?.paint ? (
						<p className="text-muted-foreground text-xs sm:mr-auto">
							Replaces its {paintName(target.paint)} paint.
						</p>
					) : null}
					<Button onClick={() => change(false)} variant="outline">
						Cancel
					</Button>
					<Button
						busy={paint.isPending}
						disabled={!(target && spec)}
						onClick={() => (target ? paint.mutate(target) : undefined)}
					>
						<PaintbrushIcon />
						{paint.isPending ? "Painting…" : "Apply paint"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
