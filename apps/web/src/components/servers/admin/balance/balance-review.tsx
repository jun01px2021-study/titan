"use client";

import { baseWeapon } from "@hype/contracts/balance/base";
import { attributesOf } from "@hype/contracts/balance/changes";
import {
	BALANCE_NOTE_MAX,
	type BalanceChange,
	type BalanceListDetail,
	type BalanceListId,
	isBanList,
	isBanned,
	listItem,
} from "@hype/contracts/balance/lists";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Input } from "@hype/ui/components/input";
import { useId, useState } from "react";

import { AttributeChanges } from "@/components/balance/attribute-changes-lazy";
import { WeaponTile } from "@/components/balance/weapon-tile";
import { countLabel } from "@/lib/format";

import { useProposeBalance } from "./balance-queries";

/** Old and new of everything in the draft, then on to the staff vote. */
export function BalanceReview({
	data,
	edits,
	isBehind,
	list,
	onOpenChange,
	onSaved,
	open,
}: {
	data: BalanceListDetail;
	edits: readonly BalanceChange[];
	/** Somebody saved a version after this draft was begun. */
	isBehind: boolean;
	list: BalanceListId;
	onOpenChange: (open: boolean) => void;
	onSaved: () => void;
	open: boolean;
}) {
	const id = useId();
	const [note, setNote] = useState("");
	const propose = useProposeBalance(list);
	const adds =
		isBanList(list) && edits.some(({ attributes }) => isBanned(attributes));
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>Put this change to the vote?</DialogTitle>
					<DialogDescription>
						{countLabel(edits.length, listItem(list))} for every server on this
						list. Staff vote on it, without you. Once they accept it, servers
						load it at their next map change and players see it in the news.
					</DialogDescription>
				</DialogHeader>
				{isBehind ? (
					<p className="rounded-lg bg-warning/15 px-3 py-2 text-sm">
						Somebody saved version {data.version} after you began. Old values
						below are from that version.
					</p>
				) : null}
				<ul className="grid gap-3">
					{edits.map((edit) => (
						<li className="rounded-lg bg-tint p-3" key={edit.id}>
							<h3 className="mb-1 flex items-center gap-2 font-medium text-sm">
								<WeaponTile className="size-9" id={edit.id} />
								<span className="min-w-0 break-words">
									{baseWeapon(list, edit.id)?.name ?? edit.id}
								</span>
							</h3>
							<AttributeChanges
								after={edit.attributes}
								before={attributesOf(list, data.changes, edit.id) ?? []}
							/>
						</li>
					))}
				</ul>
				<div className="grid gap-1.5">
					<label className="text-sm" htmlFor={id}>
						{adds
							? "Why are they banned? Players read this in game."
							: "Why, for the version list (optional)"}
					</label>
					<Input
						id={id}
						maxLength={BALANCE_NOTE_MAX}
						onChange={(event) => setNote(event.target.value)}
						value={note}
					/>
				</div>
				<DialogFooter>
					<Button
						busy={propose.isPending}
						disabled={adds && note.trim() === ""}
						onClick={() =>
							propose.mutate(
								{ base: data.version, changes: edits, note: note.trim() },
								{
									onSuccess: () => {
										onSaved();
										onOpenChange(false);
									},
								}
							)
						}
					>
						Put to the vote
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
