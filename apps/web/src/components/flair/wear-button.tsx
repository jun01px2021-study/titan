"use client";

import {
	findFlairItem,
	shownFlair,
	wearsFlairSet,
} from "@hype/contracts/flair-catalog";
import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { CheckIcon, ShirtIcon, Undo2Icon } from "lucide-react";
import type { ComponentProps } from "react";

import { toast } from "@/lib/toast";

import { useMyFlair } from "./use-my-flair";

/** Wear one profile item at once (#1525): it has no preset or slot to pick. */
export function useWearFlair(id: string) {
	const { equip, mine } = useMyFlair();
	const wear = async () => {
		const kind = findFlairItem(id)?.kind;
		if (!kind) {
			return;
		}
		try {
			await equip.mutateAsync({ itemId: id, kind });
			toast.success("Equipped", {
				description:
					kind === "siteTheme"
						? "It shows on every page of the website, only for you."
						: "It shows on your profile.",
			});
		} catch {
			// useMyFlair already said what went wrong.
		}
	};
	return {
		pending: equip.isPending,
		wear,
		worn: Object.values(shownFlair(mine.data?.equipped ?? {})).includes(id),
	};
}

function WearIcon({ pending, worn }: { pending: boolean; worn: boolean }) {
	if (worn) {
		return <CheckIcon />;
	}
	return pending ? <Spinner /> : <ShirtIcon />;
}

/**
 * "Wear it" for a profile item the player owns, wherever they see it: worn on
 * the press, without a trip to the Loadout. "Wearing it" while it is on.
 */
export function WearButton({
	id,
	...look
}: Pick<ComponentProps<typeof Button>, "className" | "size" | "variant"> & {
	id: string;
}) {
	const { pending, wear, worn } = useWearFlair(id);
	return (
		<Button busy={pending} disabled={worn} onClick={wear} {...look}>
			<WearIcon pending={pending} worn={worn} />
			{worn ? "Wearing it" : "Wear it"}
		</Button>
	);
}

/**
 * "Wear the whole set" (#1850): a theme and its matching pieces go on in one
 * press, and come off in one press while all of them are on.
 */
export function WearSetButton({
	ids,
	...look
}: Pick<ComponentProps<typeof Button>, "className" | "size" | "variant"> & {
	ids: readonly string[];
}) {
	const { equipSet, mine } = useMyFlair();
	const worn = wearsFlairSet(mine.data?.equipped ?? {}, ids);
	const press = async () => {
		try {
			await equipSet.mutateAsync({ itemIds: [...ids], on: !worn });
			toast.success(worn ? "Taken off" : "Equipped", {
				description: worn
					? "The rest of your look stays on."
					: "The whole set shows on your profile.",
			});
		} catch {
			// useMyFlair already said what went wrong.
		}
	};
	return (
		<Button
			busy={equipSet.isPending}
			disabled={mine.isPending}
			onClick={press}
			{...look}
		>
			{worn ? (
				<Undo2Icon />
			) : (
				<WearIcon pending={equipSet.isPending} worn={false} />
			)}
			{worn ? "Take the set off" : "Wear the whole set"}
		</Button>
	);
}
