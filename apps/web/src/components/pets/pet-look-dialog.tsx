"use client";

import type { PetLookOption } from "@hype/contracts/pets/api";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "@hype/ui/lib/utils";
import { PawPrintIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ItemPicture } from "@/components/items/item-picture";
import { QueryError } from "@/components/site/query-state";

import { usePetLooks, useSetPetLook } from "./pet-api";

function LookButton({
	busy,
	children,
	name,
	on,
	onPick,
	owned = true,
}: {
	busy: boolean;
	children: ReactNode;
	name: string;
	on: boolean;
	onPick: () => void;
	owned?: boolean;
}) {
	return (
		<li>
			<button
				aria-pressed={on}
				className={cn(
					"flex h-full w-full flex-col items-center gap-1 rounded-lg bg-muted p-2 text-center text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
					on ? "ring-2 ring-primary" : "enabled:hover:bg-accent"
				)}
				disabled={!owned}
				onClick={() => {
					if (!(on || busy)) {
						onPick();
					}
				}}
				type="button"
			>
				<span className="grid size-16 place-items-center">{children}</span>
				{name}
			</button>
		</li>
	);
}

/** The looks as buttons: only one that is the player's own can be picked. */
export function PetLookList({
	busy,
	look,
	onPick,
	options,
}: {
	busy: boolean;
	/** The `id` in use; null for the pet's own look. */
	look: number | null;
	onPick: (look: number | null) => void;
	options: readonly PetLookOption[];
}) {
	const locked = options.filter(({ owned }) => !owned);
	const waiting = locked.find(({ id }) => id === look);
	const button = ({ id, name, owned, picture }: PetLookOption) => (
		<LookButton
			busy={busy}
			key={id}
			name={name}
			on={id === look}
			onPick={() => onPick(id)}
			owned={owned}
		>
			<ItemPicture
				alt=""
				item={{ image: picture, itemId: null, name }}
				preview={false}
				size={64}
			/>
		</LookButton>
	);
	return (
		<div className="grid gap-4">
			{waiting ? (
				<p className="text-muted-foreground text-sm">
					You picked {waiting.name}. It comes back when you have Titan+ again;
					until then your pet has its own look.
				</p>
			) : null}
			<ul
				aria-label="Looks you can pick"
				className="grid grid-cols-3 gap-2 sm:grid-cols-4"
			>
				<LookButton
					busy={busy}
					name="Its own look"
					on={look === null}
					onPick={() => onPick(null)}
				>
					<PawPrintIcon aria-hidden className="size-8" />
				</LookButton>
				{options.filter(({ owned }) => owned).map(button)}
			</ul>
			{locked.length > 0 ? (
				<section className="grid gap-2">
					<p className="text-sm">
						These come with{" "}
						<Link className="underline underline-offset-2" href="/plus">
							Titan+
						</Link>
					</p>
					<ul
						aria-label="Looks that come with Titan+"
						className="grid grid-cols-3 gap-2 sm:grid-cols-4"
					>
						{locked.map(button)}
					</ul>
				</section>
			) : null}
		</div>
	);
}

/** Showing the pet as a player skin (#366), at the size of a pet. */
export function PetLookDialog({
	onOpenChange,
	open,
}: {
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	const looks = usePetLooks(open);
	const save = useSetPetLook();
	const body = () => {
		if (looks.data) {
			return (
				<PetLookList
					busy={save.isPending}
					look={looks.data.look}
					onPick={(look) => save.mutate({ look })}
					options={looks.data.options}
				/>
			);
		}
		return looks.error ? (
			<QueryError
				error={looks.error}
				onRetry={() => looks.refetch()}
				title="Couldn't load the looks"
			/>
		) : (
			<Skeleton className="h-64 w-full" />
		);
	};
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Change the look of your pet</DialogTitle>
					<DialogDescription>
						In the game your pet can look like a small player skin. The look
						goes with whichever pet you wear, and it keeps its name and perks.
					</DialogDescription>
				</DialogHeader>
				{body()}
			</DialogContent>
		</Dialog>
	);
}
