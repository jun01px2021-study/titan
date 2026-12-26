"use client";

// The owner's own text of a blank text item (Hud Title, Join, Join Team and
// Leave Message, Death Card, Spectator and Dead Tag, Gravestone Message):
// shown in the inspect dialog of an owned copy. Writing a Gravestone Message
// needs Titan+; without it a saved text is kept and can only be removed. The
// same checks as the server run while typing
// (@hype/contracts/item-effect-functions); the server checks again and
// decides (PUT /api/inventory/items/:id/text).
import {
	effectTextMessage,
	effectTextProblem,
} from "@hype/contracts/item-effect-functions";
import type { ItemEffectSpec } from "@hype/contracts/item-effects";
import { normalizeItemText, textLength } from "@hype/contracts/item-text-rules";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { effectItemOf } from "@/components/items/effect-art";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { INVENTORY_KEY, toastError, useInvalidateInventory } from "./hooks";

interface ItemTextView {
	editable: boolean;
	function: string;
	itemId: string;
	/** The text is not taken or shown until its owner has Titan+. */
	needsPlus: boolean;
	text: string | null;
}

const PLACEHOLDER_HINT: Record<string, string> = {
	"Join Team Message": "Use {name} for your name and {team} for the team.",
	"Join Message": "Use {name} for your name.",
	"Leave Message": "Use {name} for your name.",
};

const textPath = (inventoryId: string) =>
	`/api/inventory/items/${inventoryId}/text`;
const textKey = (inventoryId: string) =>
	[...INVENTORY_KEY, "item-text", inventoryId] as const;

interface TextItemRef {
	function: string;
	id: string;
	type: string;
}

/**
 * A text item's function with the owner's own text in it: an owned blank
 * copy reads its saved text, every other item keeps its own function. The
 * inspect window previews this (ItemPreview).
 */
export function useOwnedItemText(item: TextItemRef, owned: boolean) {
	const effect = effectItemOf({ fn: item.function, type: item.type });
	const blank = Boolean(effect && effect.text === "" && effect.spec.personal);
	const query = useQuery({
		enabled: owned && blank,
		queryFn: () => api.get<ItemTextView>(textPath(item.id)),
		queryKey: textKey(item.id),
	});
	return {
		effect,
		fn: query.data?.function || item.function,
		view: query.data,
	};
}

/** On an owned blank copy of a text item, the editor of the owner's text. */
export function ItemEffectPanel({
	item,
	owned,
}: {
	item: TextItemRef;
	owned: boolean;
}) {
	const { effect, view } = useOwnedItemText(item, owned);
	if (!(effect && view?.editable)) {
		return null;
	}
	return (
		<ItemTextEditor
			inventoryId={item.id}
			needsPlus={view.needsPlus}
			saved={view.text}
			spec={effect.spec}
		/>
	);
}

function ItemTextEditor({
	inventoryId,
	needsPlus,
	saved,
	spec,
}: {
	inventoryId: string;
	needsPlus: boolean;
	saved: string | null;
	spec: ItemEffectSpec;
}) {
	const t = useT();
	const inputId = useId();
	const client = useQueryClient();
	const invalidate = useInvalidateInventory();
	const path = textPath(inventoryId);
	const [draft, setDraft] = useState(saved ?? "");
	useEffect(() => {
		setDraft(saved ?? "");
	}, [saved]);

	const save = useMutation({
		mutationFn: (value: string | null) =>
			value === null
				? api.delete<ItemTextView>(path)
				: api.put<ItemTextView>(path, { text: value }),
		onError: toastError,
		onSuccess: (view) => {
			client.setQueryData(textKey(inventoryId), view);
			toast.success(
				view.text ? t("Your text is saved") : t("Your text is removed")
			);
			invalidate();
		},
	});

	const text = normalizeItemText(draft);
	const problem = text === "" ? null : effectTextProblem(spec, text);
	const unchanged = text === (saved ?? "");
	return (
		<form
			className="space-y-2 rounded-lg bg-muted/60 p-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (!(problem || needsPlus) && text !== "" && !unchanged) {
					save.mutate(text);
				}
			}}
		>
			<Label htmlFor={inputId}>{t("Your text")}</Label>
			<Input
				aria-describedby={`${inputId}-hint`}
				aria-invalid={problem ? true : undefined}
				disabled={needsPlus}
				id={inputId}
				maxLength={spec.maxLength * 2}
				onChange={(event) => setDraft(event.target.value)}
				placeholder={
					spec.required.includes("name")
						? t("{name} is here!")
						: t("Write it here")
				}
				value={draft}
			/>
			<p
				className={
					problem ? "text-destructive text-xs" : "text-muted-foreground text-xs"
				}
				id={`${inputId}-hint`}
			>
				{needsPlus ? (
					<>
						{saved
							? "Your text is saved and shows again when you have "
							: "To write your own message you need "}
						<Link className="underline underline-offset-2" href="/plus">
							Titan+
						</Link>
						.
					</>
				) : (
					(problem && effectTextMessage(spec, problem)) ||
					`${t("{count} of {max} characters.", { count: textLength(text), max: spec.maxLength })} ${t(PLACEHOLDER_HINT[spec.type] ?? "Plain text only.")}`
				)}
			</p>
			<div className="flex gap-2">
				<Button
					busy={save.isPending}
					disabled={needsPlus || Boolean(problem) || text === "" || unchanged}
					size="sm"
					type="submit"
				>
					{t("Save")}
				</Button>
				{saved ? (
					<Button
						busy={save.isPending}
						onClick={() => save.mutate(null)}
						size="sm"
						type="button"
						variant="ghost"
					>
						{t("Remove my text")}
					</Button>
				) : null}
			</div>
		</form>
	);
}
