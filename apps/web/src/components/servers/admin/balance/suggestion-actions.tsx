"use client";

// What staff do with a suggested change (#1706). Mods take one off the player
// vote. A passed one is for the staff vote (#1824); admins may give it other
// values, which starts that vote again.
import { attributesOf, sameAttributes } from "@hype/contracts/balance/changes";
import {
	BALANCE_NOTE_MAX,
	type BalanceAttribute,
	isBanList,
	isTextList,
	listItem,
	listItemName,
} from "@hype/contracts/balance/lists";
import {
	type BalanceLive,
	type BalanceSuggestion,
	withSuggestion,
} from "@hype/contracts/balance/suggestions";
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
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useId, useState } from "react";

import { WORKSHOP_REVIEWS_NAV_ITEM } from "@/components/admin/workshop-reviews/workshop-reviews-nav";
import { AttributeChanges } from "@/components/balance/attribute-changes-lazy";

import { useDialogTarget } from "../staff-list-parts";
import { useDeclineSuggestion, useProposeValues } from "./balance-queries";

const BalanceEditor = dynamic(
	() =>
		import("@/components/balance/balance-editor").then((m) => m.BalanceEditor),
	{ ssr: false }
);

function NoteField({
	label,
	onChange,
	value,
}: {
	label: string;
	onChange: (value: string) => void;
	value: string;
}) {
	const id = useId();
	return (
		<div className="grid gap-1.5">
			<label className="text-sm" htmlFor={id}>
				{label}
			</label>
			<Input
				id={id}
				maxLength={BALANCE_NOTE_MAX}
				onChange={(event) => onChange(event.target.value)}
				value={value}
			/>
		</div>
	);
}

interface DialogProps {
	live: BalanceLive;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	suggestion: BalanceSuggestion;
}

/** The change is about something that is not the same any more. */
function ChangedSince({ list }: { list: BalanceSuggestion["list"] }) {
	return (
		<p className="rounded-lg bg-warning/15 px-3 py-2 text-sm">
			The {listItem(list)} changed after this was suggested.{" "}
			{isTextList(list)
				? "The voted text takes the place of the one there now."
				: "Only the voted change goes in, the rest stays as it is now."}
		</p>
	);
}

/** Other values than the voted ones, for the staff vote. */
function ValuesDialog({ live, onOpenChange, open, suggestion }: DialogProps) {
	const { after, before, id, list, weapon } = suggestion;
	const now = attributesOf(list, live.changes, weapon.id) ?? before;
	const voted = withSuggestion(before, after, now);
	const [edited, setEdited] = useState<BalanceAttribute[] | null>(null);
	const [editing, setEditing] = useState(false);
	const [note, setNote] = useState("");
	const propose = useProposeValues();
	const next = edited ?? voted;
	const isSame = sameAttributes(now, next);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>
						Change what staff vote on for {listItemName(list, weapon.name)}
					</DialogTitle>
					<DialogDescription>
						Staff vote on what you set here in place of what players voted for.
						Votes that staff gave so far are cleared.
					</DialogDescription>
				</DialogHeader>
				{sameAttributes(now, before) ? null : <ChangedSince list={list} />}
				{isSame ? (
					<p className="text-sm">
						The {listItem(list)} is like this already, so there is nothing to
						vote on.
					</p>
				) : (
					<AttributeChanges after={next} before={now} />
				)}
				{isBanList(list) ? null : (
					<div className="flex flex-wrap gap-2">
						<Button onClick={() => setEditing(true)} variant="outline">
							{isTextList(list) ? "Change text" : "Change values"}
						</Button>
						{edited ? (
							<Button onClick={() => setEdited(null)} variant="ghost">
								Back to what was voted
							</Button>
						) : null}
					</div>
				)}
				<NoteField
					label="Note for players (optional)"
					onChange={setNote}
					value={note}
				/>
				<DialogFooter>
					<Button
						busy={propose.isPending}
						disabled={!edited || isSame}
						onClick={() =>
							edited &&
							propose.mutate(
								{
									attributes: edited,
									base: live.version,
									id,
									note: note.trim(),
								},
								{ onSuccess: () => onOpenChange(false) }
							)
						}
					>
						Put to the vote
					</Button>
				</DialogFooter>
				{editing ? (
					<BalanceEditor
						list={list}
						live={now}
						onOpenChange={setEditing}
						onSave={setEdited}
						open
						saveLabel={isTextList(list) ? "Use this text" : "Use these values"}
						weapon={{ ...weapon, attributes: next, keys: [] }}
					/>
				) : null}
			</DialogContent>
		</Dialog>
	);
}

function DeclineDialog({
	onOpenChange,
	open,
	suggestion: { id, list, weapon },
}: Omit<DialogProps, "live">) {
	const [reason, setReason] = useState("");
	const decline = useDeclineSuggestion(list);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						Take {listItemName(list, weapon.name)} off the vote?
					</DialogTitle>
					<DialogDescription>
						The player vote ends now and the change is declined. The player is
						told why.
					</DialogDescription>
				</DialogHeader>
				<NoteField label="Why" onChange={setReason} value={reason} />
				<DialogFooter>
					<Button
						busy={decline.isPending}
						disabled={reason.trim() === ""}
						onClick={() =>
							decline.mutate(
								{ id, reason: reason.trim() },
								{ onSuccess: () => onOpenChange(false) }
							)
						}
						variant="destructive"
					>
						Take off the vote
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** The open staff votes on suggestions for this weapon. */
const staffVoteHref = (weapon: string) =>
	`${WORKSHOP_REVIEWS_NAV_ITEM.href}?${new URLSearchParams({ kind: "suggestion", q: weapon })}` as Route;

export function SuggestionActions({
	canPropose,
	live,
	suggestion,
}: {
	/** Admins, and never the one who suggested it. */
	canPropose: boolean;
	live: BalanceLive;
	suggestion: BalanceSuggestion;
}) {
	const values = useDialogTarget<true>();
	const decline = useDialogTarget<true>();
	const { list, status, weapon } = suggestion;
	if (status !== "open" && status !== "passed") {
		return null;
	}
	return (
		<div className="flex flex-wrap gap-2">
			{status === "passed" ? (
				<Button
					className="max-sm:h-11"
					nativeButton={false}
					render={<Link href={staffVoteHref(weapon.name)} />}
				>
					Staff vote
				</Button>
			) : (
				<Button
					className="max-sm:h-11"
					onClick={() => decline.show(true)}
					variant="outline"
				>
					Take off the vote
				</Button>
			)}
			{canPropose && status === "passed" && !isBanList(list) ? (
				<Button
					className="max-sm:h-11"
					onClick={() => values.show(true)}
					variant="outline"
				>
					{isTextList(list) ? "Change text" : "Change values"}
				</Button>
			) : null}
			{values.target ? (
				<ValuesDialog
					key={`values-${values.id}`}
					live={live}
					onOpenChange={values.setOpen}
					open={values.open}
					suggestion={suggestion}
				/>
			) : null}
			{decline.target ? (
				<DeclineDialog
					key={`decline-${decline.id}`}
					onOpenChange={decline.setOpen}
					open={decline.open}
					suggestion={suggestion}
				/>
			) : null}
		</div>
	);
}
