"use client";

import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Spinner } from "@hype/ui/components/spinner";
import { useEffect, useState } from "react";

const NAME_ID = "host-file-name";
const BAD_NAME_RE = /[/\\]|^\.|^\s|\s$/;

/** Asks for one file or folder name: a new folder, or a new name. */
export function NameDialog({
	action,
	busy,
	initial,
	onClose,
	onSave,
	title,
}: {
	action: string;
	busy: boolean;
	initial: string;
	onClose: () => void;
	onSave: (name: string) => void;
	title: string | null;
}) {
	const [name, setName] = useState(initial);
	useEffect(() => {
		if (title !== null) {
			setName(initial);
		}
	}, [initial, title]);
	const bad = BAD_NAME_RE.test(name);
	const ready = name.trim() !== "" && name !== initial && !bad;
	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			open={title !== null}
		>
			<DialogContent className="sm:max-w-sm">
				<form
					className="space-y-4"
					noValidate
					onSubmit={(e) => {
						e.preventDefault();
						if (ready) {
							onSave(name);
						}
					}}
				>
					<DialogHeader>
						<DialogTitle>{title}</DialogTitle>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={NAME_ID}>Name</FieldLabel>
						<Input
							autoCapitalize="off"
							autoComplete="off"
							id={NAME_ID}
							maxLength={120}
							onChange={(e) => setName(e.target.value)}
							spellCheck={false}
							value={name}
						/>
						{bad ? (
							<p className="text-sm text-warning">
								A name has no slashes, does not start with a dot and has no
								space at either end.
							</p>
						) : null}
					</Field>
					<DialogFooter>
						<Button onClick={onClose} type="button" variant="outline">
							Cancel
						</Button>
						<Button busy={busy} disabled={!ready} type="submit">
							{busy ? <Spinner /> : null}
							{action}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
