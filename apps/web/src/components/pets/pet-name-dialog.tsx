"use client";

import { charLength } from "@hype/contracts/name-tags";
import { checkPetName, PET_NAME_MAX } from "@hype/contracts/pets/names";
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
import { Label } from "@hype/ui/components/label";
import { type FormEvent, useId, useState } from "react";

import { useRenamePet } from "./pet-api";
import { PET_NAME_RULE } from "./pet-words";

/** Naming a pet (#1608). Everyone who sees the pet sees the name. */
export function PetNameDialog({
	name,
	onOpenChange,
	open,
	petId,
	speciesName,
}: {
	/** The name it has; "" for none. */
	name: string;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	petId: string;
	speciesName: string;
}) {
	const id = useId();
	const [typed, setTyped] = useState(name);
	const rename = useRenamePet(petId, () => onOpenChange(false));
	const check = checkPetName(typed);
	const next = check.ok ? check.name : null;
	const ready = Boolean(next) && next !== name;
	const save = (event: FormEvent) => {
		event.preventDefault();
		if (next && ready && !rename.isPending) {
			rename.mutate({ name: next });
		}
	};
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-md">
				<form className="grid gap-4" onSubmit={save}>
					<DialogHeader>
						<DialogTitle>Name your {speciesName}</DialogTitle>
						<DialogDescription>Everyone can see this name.</DialogDescription>
					</DialogHeader>
					<div className="grid gap-2">
						<div className="flex items-baseline justify-between gap-3">
							<Label htmlFor={id}>Name</Label>
							<span className="text-muted-foreground text-xs tabular-nums">
								{charLength(typed.trim())} of {PET_NAME_MAX}
							</span>
						</div>
						<Input
							aria-describedby={check.ok ? undefined : `${id}-problem`}
							aria-invalid={!check.ok}
							autoComplete="off"
							id={id}
							onChange={(event) => setTyped(event.target.value)}
							value={typed}
						/>
						{check.ok ? null : (
							<p
								className="text-destructive text-xs"
								id={`${id}-problem`}
								role="status"
							>
								{PET_NAME_RULE}
							</p>
						)}
					</div>
					<DialogFooter>
						{name ? (
							<Button
								className="sm:mr-auto"
								disabled={rename.isPending}
								onClick={() => rename.mutate({ name: "" })}
								type="button"
								variant="ghost"
							>
								Take name off
							</Button>
						) : null}
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button busy={rename.isPending} disabled={!ready} type="submit">
							Save name
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
