"use client";

// Strange items in the inspect view (#1358, #316): the Use card of a Strangifier
// or a Strange Count Transfer Tool you own, and the count of a Strange copy.
import type { InventoryRow } from "@hype/contracts/inventory";
import { strangeLine } from "@hype/contracts/strange";
import {
	STRANGE_TOOLS,
	type StrangeToolKind,
	strangeToolKind,
} from "@hype/contracts/strange-tools";
import { SwordsIcon } from "lucide-react";
import { useState } from "react";

import { ToolCard } from "@/components/tool-items/tool-cards";

import { StrangePicker } from "./strange-picker";
import { STRANGE_WORDS, toNextRank } from "./strange-words";

function StrangeToolCard({
	item,
	kind,
	onDone,
}: {
	item: InventoryRow;
	kind: StrangeToolKind;
	onDone: () => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<ToolCard
			icon={<SwordsIcon aria-hidden className="size-6 shrink-0" />}
			name={STRANGE_WORDS[kind].name}
			onUse={() => setOpen(true)}
			text={STRANGE_WORDS[kind].card}
			use={
				<>
					<SwordsIcon />
					{kind === "transfer" ? "Use tool" : `Use ${STRANGE_TOOLS[kind].type}`}
				</>
			}
		>
			{open ? (
				<StrangePicker
					kind={kind}
					onDone={onDone}
					onOpenChange={setOpen}
					open
					tool={item}
				/>
			) : null}
		</ToolCard>
	);
}

/** Nothing for an item that is neither Strange nor one of the tools. */
export function StrangePanel({
	item,
	owned,
	onDone,
}: {
	item: InventoryRow;
	/** The viewer owns this copy (the inspect view has actions). */
	owned: boolean;
	onDone: () => void;
}) {
	const tool = strangeToolKind(item.type);
	if (tool) {
		return owned ? (
			<StrangeToolCard item={item} kind={tool} onDone={onDone} />
		) : null;
	}
	const { strange } = item;
	return strange ? (
		<div className="flex items-start gap-2 rounded-lg bg-tint px-3 py-2.5">
			<SwordsIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
			<div className="min-w-0">
				<p className="text-sm tabular-nums">{strangeLine(strange)}</p>
				<p className="text-muted-foreground text-xs">
					{toNextRank(strange.kills)}
					{owned
						? " Your kills on our servers count while you have it equipped."
						: null}
				</p>
			</div>
		</div>
	) : null;
}
