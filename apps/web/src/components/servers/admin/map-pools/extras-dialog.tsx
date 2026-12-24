"use client";

import { cleanNote, POOL_NOTE_MAX } from "@hype/contracts/multimod-pool";
import {
	POOL_GROUP_MAX,
	type PoolCategory,
} from "@hype/contracts/staff-map-pools";
import type { UmcScope } from "@hype/contracts/umc-options";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Switch } from "@hype/ui/components/switch";
import { Textarea } from "@hype/ui/components/textarea";
import { useId, useRef, useState } from "react";

import { useFormErrors } from "@/hooks/use-form-errors";

import { noteProblem, optionProblem } from "./multimod-draft";
import { OptionFields, type OptionRow } from "./option-fields";

const OFF_HINT: Record<UmcScope, string> = {
	category: "Off: it stays here with its maps, but no server gets them.",
	map: "Off: the map stays here, but no server gets it.",
};

/**
 * What a category or a map has besides its place: its name (a category), on
 * or off, a note and the options of umc_mapcycle.txt.
 */
export function ExtrasDialog({
	confirmLabel = "Done",
	description,
	locked = null,
	nameProblem,
	onDone,
	onOpenChange,
	open,
	scope,
	start,
	title,
}: {
	confirmLabel?: string;
	description: string;
	/** Why it cannot be switched on; null when it can. */
	locked?: string | null;
	/** Given when the name can be changed. */
	nameProblem?: (name: string) => string | null;
	onDone: (next: Required<PoolCategory>) => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	scope: UmcScope;
	start: PoolCategory;
	title: string;
}) {
	const id = useId();
	const form = useFormErrors();
	const count = useRef(0);
	const newId = () => {
		count.current += 1;
		return `${id}-new-${count.current}`;
	};
	const [name, setName] = useState(start.name);
	const [note, setNote] = useState(start.note ?? "");
	const [off, setOff] = useState(start.off ?? false);
	const [rows, setRows] = useState<readonly OptionRow[]>(() =>
		(start.options ?? []).map((option, at) => ({
			...option,
			id: `${id}-option-${at}`,
		}))
	);
	const nameId = `${id}-name`;
	const noteId = `${id}-note`;
	const onId = `${id}-on`;
	const problems = () => ({
		[nameId]: nameProblem?.(name),
		[noteId]: noteProblem(note),
		...Object.fromEntries(
			rows.map((row) => [row.id, optionProblem(scope, row)])
		),
	});
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<form
					className="min-w-0 space-y-5"
					noValidate
					onSubmit={form.onSubmit(() => {
						onDone({
							name: name.trim(),
							note: cleanNote(note),
							off,
							options: rows.map(({ key, value }) => ({ key, value })),
						});
						onOpenChange(false);
					}, problems)}
				>
					<DialogHeader>
						<DialogTitle className="break-words pr-8">{title}</DialogTitle>
						<DialogDescription>{description}</DialogDescription>
					</DialogHeader>
					{nameProblem ? (
						<Field>
							<FieldLabel htmlFor={nameId}>Name</FieldLabel>
							<Input
								autoComplete="off"
								id={nameId}
								maxLength={POOL_GROUP_MAX}
								onChange={(e) => {
									setName(e.target.value);
									form.clear(nameId);
								}}
								value={name}
								{...form.invalid(nameId)}
							/>
							{form.error(nameId)}
						</Field>
					) : null}
					<div className="flex items-start justify-between gap-3">
						<label className="min-w-0 flex-1 text-sm" htmlFor={onId}>
							<span className="block font-medium">Switched on</span>
							<span className="block text-muted-foreground text-xs">
								{locked ?? OFF_HINT[scope]}
							</span>
						</label>
						<Switch
							checked={!off}
							disabled={off && locked !== null}
							id={onId}
							onCheckedChange={(on) => setOff(!on)}
						/>
					</div>
					<Field>
						<FieldLabel htmlFor={noteId}>Note for staff</FieldLabel>
						<Textarea
							id={noteId}
							maxLength={POOL_NOTE_MAX}
							onChange={(e) => {
								setNote(e.target.value);
								form.clear(noteId);
							}}
							rows={2}
							value={note}
							{...form.invalid(noteId)}
						/>
						{form.error(noteId)}
					</Field>
					<OptionFields
						form={form}
						newId={newId}
						onChange={setRows}
						rows={rows}
						scope={scope}
					/>
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button type="submit">{confirmLabel}</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
