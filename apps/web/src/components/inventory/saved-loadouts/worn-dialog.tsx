"use client";

// The two small windows of the loadout bar (#2031). Save asks for a name and
// who can see it. Share opens only when there is something to ask: a loadout
// without a name yet, one that only its maker can open, or one that changed
// since it was saved.

import type { PresetLoadout } from "@hype/contracts/tf2-creations/active";
import type { Visibility } from "@hype/contracts/tf2-creations/index";
import type { WeaponClass } from "@hype/contracts/weapon-loadout";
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
import { type UseMutationResult, useMutation } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";

import { MAX_LOADOUT_NAME } from "@/components/tf2/loadout-link";
import { loadoutErrorText } from "@/components/tf2/loadouts/loadout-errors";
import { PRESET_LOADOUTS_KEY } from "@/components/tf2/loadouts/loadout-keys";
import { openHref } from "@/components/tf2/loadouts/loadout-payload";
import { useRefreshLoadouts } from "@/components/tf2/loadouts/loadout-queries";
import { giveLink } from "@/components/tf2/loadouts/share-link";
import { VisibilitySelect } from "@/components/tf2/loadouts/visibility-select";
import { saveTurn } from "@/lib/instant-save";
import { toast } from "@/lib/toast";

import { saveWorn, shareWorn } from "./save-worn";

export type WornDialogKind = "save" | "share";

/** A save that waits for the picks on their way, then closes the window. */
function useWornSave<Request, Answer>(
	send: (request: Request) => Promise<Answer>,
	done: (answer: Answer) => void
): UseMutationResult<Answer, Error, Request> {
	const refresh = useRefreshLoadouts();
	return useMutation({
		mutationFn: send,
		onError: (error) => toast.error(loadoutErrorText(error)),
		onSuccess: (answer) => {
			done(answer);
			// Not awaited: the window is closed by now.
			refresh();
		},
		scope: saveTurn(PRESET_LOADOUTS_KEY),
	});
}

function NameField({
	name,
	onName,
}: {
	name: string;
	onName: (name: string) => void;
}) {
	const id = useId();
	return (
		<Field>
			<FieldLabel htmlFor={id}>Name</FieldLabel>
			<Input
				autoComplete="off"
				id={id}
				maxLength={MAX_LOADOUT_NAME}
				onChange={(event) => onName(event.target.value)}
				required
				value={name}
			/>
		</Field>
	);
}

interface FormProps {
	cls: WeaponClass;
	onClose: () => void;
	preset: number;
	worn: PresetLoadout;
}

/** The first name: the saved one, else the class. */
const firstName = ({ name, saved }: PresetLoadout, cls: WeaponClass): string =>
	saved?.name ?? (name || cls.name);

function SaveForm({ cls, onClose, preset, worn }: FormProps) {
	const { saved } = worn;
	const [name, setName] = useState(() => firstName(worn, cls));
	const [visibility, setVisibility] = useState<Visibility>(
		saved?.visibility ?? "private"
	);
	const save = useWornSave(saveWorn, (made) => {
		onClose();
		toast.success("Saved to My loadouts", { description: made.name });
	});
	const send = (asNew: boolean) =>
		save.mutate({ asNew, cls, name: name.trim(), preset, visibility });
	const press = (event: FormEvent) => {
		event.preventDefault();
		send(!saved);
	};
	const busyAs = (asNew: boolean) =>
		save.isPending && save.variables.asNew === asNew;
	return (
		<form className="grid gap-4" onSubmit={press}>
			<DialogHeader>
				<DialogTitle>Save this {cls.name} loadout</DialogTitle>
				<DialogDescription>
					{saved
						? `Save changes writes over ${saved.name}. Save as new leaves it as it is.`
						: "It goes into My loadouts, and you can wear it on any preset."}
				</DialogDescription>
			</DialogHeader>
			<NameField name={name} onName={setName} />
			<Field>
				<span className="font-medium text-sm">Who can see it</span>
				<VisibilitySelect
					disabled={save.isPending}
					label="Who can see this loadout"
					onPick={setVisibility}
					value={visibility}
				/>
			</Field>
			<DialogFooter>
				{saved ? (
					<Button
						busy={busyAs(true)}
						disabled={save.isPending || !name.trim()}
						onClick={() => send(true)}
						type="button"
						variant="outline"
					>
						Save as new
					</Button>
				) : null}
				<Button
					busy={busyAs(!saved)}
					disabled={save.isPending || !name.trim()}
					type="submit"
				>
					{saved ? "Save changes" : "Save"}
				</Button>
			</DialogFooter>
		</form>
	);
}

/** Why Share asks before it hands over the link. */
function shareWords({ saved }: PresetLoadout): string {
	if (!saved) {
		return "Anyone with the link can open it. It goes into My loadouts too.";
	}
	return [
		saved.changed ? "You changed it since you saved it." : "",
		saved.visibility === "private"
			? "Only you can open it now. Once shared, anyone with the link can."
			: "",
	]
		.filter(Boolean)
		.join(" ");
}

function ShareForm({ cls, onClose, preset, worn }: FormProps) {
	const { saved } = worn;
	const [name, setName] = useState(() => firstName(worn, cls));
	const share = useWornSave(shareWorn, (made) => {
		onClose();
		giveLink({ path: openHref(made.slug), title: made.name });
	});
	const send = (save: boolean) =>
		share.mutate({ cls, name: name.trim(), preset, save });
	const press = (event: FormEvent) => {
		event.preventDefault();
		send(true);
	};
	const busyAs = (save: boolean) =>
		share.isPending && share.variables.save === save;
	return (
		<form className="grid gap-4" onSubmit={press}>
			<DialogHeader>
				<DialogTitle>
					Share {saved ? saved.name : `this ${cls.name} loadout`}
				</DialogTitle>
				<DialogDescription>{shareWords(worn)}</DialogDescription>
			</DialogHeader>
			{saved ? null : <NameField name={name} onName={setName} />}
			<DialogFooter>
				{saved?.changed ? (
					<Button
						busy={busyAs(false)}
						disabled={share.isPending}
						onClick={() => send(false)}
						type="button"
						variant="outline"
					>
						Share as saved
					</Button>
				) : null}
				<Button
					busy={busyAs(true)}
					disabled={share.isPending || !(saved || name.trim())}
					type="submit"
				>
					{saved?.changed ? "Save and share" : "Share"}
				</Button>
			</DialogFooter>
		</form>
	);
}

export function WornDialog({
	kind,
	open,
	...form
}: FormProps & {
	kind: WornDialogKind;
	open: boolean;
}) {
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					form.onClose();
				}
			}}
			open={open}
		>
			<DialogContent>
				{kind === "save" ? <SaveForm {...form} /> : <ShareForm {...form} />}
			</DialogContent>
		</Dialog>
	);
}
