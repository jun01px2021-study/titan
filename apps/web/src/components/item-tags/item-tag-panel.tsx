"use client";

// The Naming Tag and the Description Tag in the inspect view (#1358): one you
// own opens the picker, and an item somebody wrote on says what it really is
// and what was written, with a way for its owner to take it off.
import type { InventoryRow } from "@hype/contracts/inventory";
import {
	ITEM_TAG_KINDS,
	ITEM_TAGS,
	type ItemTagKind,
	itemTagKind,
	quoted,
	realNameLine,
} from "@hype/contracts/item-tags";
import { PenLineIcon } from "lucide-react";
import { Fragment, useState } from "react";

import { ToolCard, ToolMarkLine } from "@/components/tool-items/tool-cards";

import { clearItemTag } from "./item-tag-api";
import { ItemTagPicker } from "./item-tag-picker";
import { ITEM_TAG_WORDS } from "./item-tag-words";
import { StaffItemTagButton } from "./staff-item-tag-button";

function TagCard({
	item,
	kind,
	onDone,
}: {
	item: InventoryRow;
	kind: ItemTagKind;
	onDone: () => void;
}) {
	const [open, setOpen] = useState(false);
	const { maxLength, type } = ITEM_TAGS[kind];
	return (
		<ToolCard
			icon={<PenLineIcon aria-hidden className="size-6 shrink-0" />}
			name={`Up to ${maxLength} characters`}
			onUse={() => setOpen(true)}
			text={ITEM_TAG_WORDS[kind].card}
			use={
				<>
					<PenLineIcon />
					Use {type}
				</>
			}
		>
			<ItemTagPicker
				kind={kind}
				onDone={onDone}
				onOpenChange={setOpen}
				open={open}
				tool={item}
			/>
		</ToolCard>
	);
}

/**
 * What the inspect view shows for tags: the Use card of a tag you own, or the
 * real name and the description of an item somebody wrote on. Nothing for every
 * other item.
 */
export function ItemTagPanel({
	item,
	owned,
	onDone,
}: {
	item: InventoryRow;
	/** The viewer owns this copy (the inspect view has actions). */
	owned: boolean;
	onDone: () => void;
}) {
	const tag = itemTagKind(item.type);
	if (tag) {
		return owned ? <TagCard item={item} kind={tag} onDone={onDone} /> : null;
	}
	return ITEM_TAG_KINDS.map((kind) => {
		const text = item[ITEM_TAGS[kind].field];
		return text ? (
			<Fragment key={kind}>
				<ToolMarkLine
					done={ITEM_TAG_WORDS[kind].removed}
					hold={ITEM_TAG_WORDS[kind].remove}
					icon={<PenLineIcon aria-hidden className="size-4 shrink-0" />}
					// The window's title is the name already: this says what it is.
					line={kind === "name" ? realNameLine(item.name) : quoted(text)}
					onDone={onDone}
					owned={owned}
					undo={() => clearItemTag(kind, item.id)}
				/>
				{owned ? null : (
					<StaffItemTagButton
						itemId={item.id}
						kind={kind}
						text={quoted(text)}
					/>
				)}
			</Fragment>
		) : null;
	});
}
