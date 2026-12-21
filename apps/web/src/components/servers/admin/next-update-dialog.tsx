"use client";

// Admin > Servers > Maps: set or clear when the next map rotation update lands
// (#427). The public Maps page counts down to it; nothing shows when none is set.
import type { MapNextUpdate } from "@hype/contracts/maps";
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { UtcDateTimeField } from "@/components/admin/news/utc-field";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { fromUtcInputValue, toUtcInputValue } from "@/lib/utc";

const NEXT_UPDATE_KEY = ["maps", "next-update"] as const;
const DAY_MS = 86_400_000;

/** In `days` days at 18:00 UTC, the usual evening slot. */
function daysAhead(days: number): string {
	const at = new Date(Date.now() + days * DAY_MS);
	at.setUTCHours(18, 0, 0, 0);
	return toUtcInputValue(at);
}

const QUICK = [
	{
		hint: "Set the update to tomorrow at 18:00 UTC",
		label: "Tomorrow",
		value: () => daysAhead(1),
	},
	{
		hint: "Set the update to one week from now at 18:00 UTC",
		label: "In a week",
		value: () => daysAhead(7),
	},
	{
		hint: "Set the update to two weeks from now at 18:00 UTC",
		label: "In two weeks",
		value: () => daysAhead(14),
	},
];

export function NextUpdateDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const queryClient = useQueryClient();
	const current = useQuery({
		enabled: open,
		queryFn: () =>
			api.get<MapNextUpdate>("/api/maps/next-update", undefined, {
				cache: "no-store",
			}),
		queryKey: NEXT_UPDATE_KEY,
	});
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-md">
				{current.data ? (
					<NextUpdateForm
						current={current.data}
						onDone={(next) => {
							queryClient.setQueryData(NEXT_UPDATE_KEY, next);
							onOpenChange(false);
						}}
					/>
				) : (
					<DialogHeader>
						<DialogTitle>Next map update</DialogTitle>
						<DialogDescription>
							{current.isError
								? "Could not load the current date."
								: "Loading..."}
						</DialogDescription>
					</DialogHeader>
				)}
			</DialogContent>
		</Dialog>
	);
}

function NextUpdateForm({
	current,
	onDone,
}: {
	current: MapNextUpdate;
	onDone: (next: MapNextUpdate) => void;
}) {
	const [at, setAt] = useState(
		current.at ? toUtcInputValue(current.at) : daysAhead(7)
	);
	const [note, setNote] = useState(current.note);
	const form = useFormErrors();
	const save = useMutation({
		mutationFn: (body: { at: string | null; note: string }) =>
			api.put<MapNextUpdate>("/api/servers/admin/maps/next-update", body),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not save the date")),
		onSuccess: (next) => {
			toast.success(
				next.at ? "The Maps page now counts down to it." : "Countdown removed."
			);
			onDone(next);
		},
	});
	const iso = fromUtcInputValue(at);
	return (
		<form
			className="space-y-4"
			noValidate
			onSubmit={form.onSubmit(
				() => save.mutate({ at: iso, note: note.trim() }),
				() => ({
					"next-update-at":
						iso && new Date(iso).getTime() > Date.now()
							? null
							: "Pick a time in the future.",
				})
			)}
		>
			<DialogHeader>
				<DialogTitle>Next map update</DialogTitle>
				<DialogDescription>
					The Maps page counts down to this time. It hides itself once the time
					passes.
				</DialogDescription>
			</DialogHeader>
			<UtcDateTimeField
				error={form.error("next-update-at")}
				id="next-update-at"
				invalid={form.invalid("next-update-at")}
				label="Update time"
				onChange={(value) => {
					setAt(value);
					form.clear("next-update-at");
				}}
				quick={QUICK}
				value={at}
			/>
			<Field>
				<FieldLabel htmlFor="next-update-note">Note (optional)</FieldLabel>
				<Input
					id="next-update-note"
					maxLength={140}
					onChange={(e) => setNote(e.target.value)}
					placeholder="12 new MvM maps"
					value={note}
				/>
			</Field>
			<DialogFooter>
				{current.at ? (
					<Button
						disabled={save.isPending}
						onClick={() => save.mutate({ at: null, note: "" })}
						type="button"
						variant="ghost"
					>
						Remove countdown
					</Button>
				) : null}
				<Button disabled={save.isPending} type="submit">
					Save
				</Button>
			</DialogFooter>
		</form>
	);
}
