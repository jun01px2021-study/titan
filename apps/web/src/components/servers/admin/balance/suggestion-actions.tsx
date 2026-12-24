"use client";

// What staff do with a suggested change (#1706): admins put it in the list, as
// voted or with other values; mods decline it.
import { attributesOf, sameAttributes } from "@hype/contracts/balance/changes";
import {
	BALANCE_NOTE_MAX,
	type BalanceAttribute,
	isBanList,
	isBanned,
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
import dynamic from "next/dynamic";
import { useId, useState } from "react";

import { AttributeChanges } from "@/components/balance/attribute-changes-lazy";

import { useDialogTarget } from "../staff-list-parts";
import { useAcceptSuggestion, useDeclineSuggestion } from "./balance-queries";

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

function AcceptDialog({ live, onOpenChange, open, suggestion }: DialogProps) {
	const { after, before, id, list, weapon } = suggestion;
	const now = attributesOf(list, live.changes, weapon.id) ?? before;
	const voted = withSuggestion(before, after, now);
	const [edited, setEdited] = useState<BalanceAttribute[] | null>(null);
	const [editing, setEditing] = useState(false);
	const [note, setNote] = useState("");
	const accept = useAcceptSuggestion(list);
	const next = edited ?? voted;
	const isSame = sameAttributes(now, next);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>
						Accept the change of {listItemName(list, weapon.name)}?
					</DialogTitle>
					<DialogDescription>
						It becomes version {live.version + 1} of the list. Servers load it
						at their next map change and players see it in the news.
					</DialogDescription>
				</DialogHeader>
				{sameAttributes(now, before) ? null : <ChangedSince list={list} />}
				{isSame ? (
					<p className="text-sm">
						The {listItem(list)} is like this already, so there is nothing to
						accept.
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
					label={
						isBanList(list) && isBanned(next)
							? "Why it is banned, as players read it in game (empty: the suggestion's own words)"
							: "Note for players (optional)"
					}
					onChange={setNote}
					value={note}
				/>
				<DialogFooter>
					<Button
						busy={accept.isPending}
						disabled={isSame}
						onClick={() =>
							accept.mutate(
								{
									...(edited ? { attributes: edited } : {}),
									base: live.version,
									id,
									note: note.trim(),
								},
								{ onSuccess: () => onOpenChange(false) }
							)
						}
					>
						Accept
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
	suggestion: { id, list, status, weapon },
}: Omit<DialogProps, "live">) {
	const [reason, setReason] = useState("");
	const decline = useDeclineSuggestion(list);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						Decline the change of {listItemName(list, weapon.name)}?
					</DialogTitle>
					<DialogDescription>
						{status === "open"
							? "The vote ends now. The player is told why."
							: "The player is told why."}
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
						Decline
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

export function SuggestionActions({
	canAccept,
	live,
	suggestion,
}: {
	canAccept: boolean;
	live: BalanceLive;
	suggestion: BalanceSuggestion;
}) {
	const accept = useDialogTarget<true>();
	const decline = useDialogTarget<true>();
	const { status } = suggestion;
	if (status !== "open" && status !== "passed") {
		return null;
	}
	return (
		<div className="flex flex-wrap gap-2">
			{canAccept && status === "passed" ? (
				<Button className="max-sm:h-11" onClick={() => accept.show(true)}>
					Accept
				</Button>
			) : null}
			<Button
				className="max-sm:h-11"
				onClick={() => decline.show(true)}
				variant="outline"
			>
				Decline
			</Button>
			{accept.target ? (
				<AcceptDialog
					key={`accept-${accept.id}`}
					live={live}
					onOpenChange={accept.setOpen}
					open={accept.open}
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
