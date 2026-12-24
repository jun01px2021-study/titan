"use client";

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
import { useState } from "react";

import { useFormErrors } from "@/hooks/use-form-errors";

const PLACE_ID = "pool-map-place";

/** Move a map or category by number: quicker than a long drag, and works with the keyboard. */
export function MoveMapDialog({
	map,
	noun = "map",
	place,
	total,
	open,
	onOpenChange,
	onMove,
}: {
	map: string;
	noun?: "category" | "map";
	/** Where it is now, from 1. */
	place: number;
	total: number;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onMove: (place: number) => void;
}) {
	const form = useFormErrors();
	const [value, setValue] = useState(String(place));
	const wanted = Number(value);
	const valid = Number.isInteger(wanted) && wanted >= 1 && wanted <= total;
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<form
					className="space-y-4"
					noValidate
					onSubmit={form.onSubmit(
						() => {
							onMove(wanted);
							onOpenChange(false);
						},
						() => ({
							[PLACE_ID]: valid ? null : `Enter a number from 1 to ${total}.`,
						})
					)}
				>
					<DialogHeader>
						<DialogTitle className="break-all pr-8">Move {map}</DialogTitle>
						<DialogDescription>
							{noun === "map"
								? "The other maps shift to make room."
								: "Its maps move with it. The other categories shift to make room."}
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={PLACE_ID}>Place, 1 to {total}</FieldLabel>
						<Input
							autoComplete="off"
							id={PLACE_ID}
							inputMode="numeric"
							onChange={(e) => {
								setValue(e.target.value.trim());
								form.clear(PLACE_ID);
							}}
							value={value}
							{...form.invalid(PLACE_ID)}
						/>
						{form.error(PLACE_ID)}
					</Field>
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button type="submit">Move {noun}</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
