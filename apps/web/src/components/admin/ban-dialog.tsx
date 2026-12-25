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
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { Person } from "./kit/person";
import {
	BAN_LENGTHS,
	BAN_UNITS,
	type BanLength,
	type BanUnit,
	banMinutes,
	customLengthProblem,
} from "./people/ban-length";
import { scopeProblem, scopeValue } from "./people/server-scope";
import { ServerScopePicker } from "./people/server-scope-picker";
import { SimpleSelect } from "./simple-select";

const REASON = "ban-reason";
const CUSTOM = "ban-custom";
const SCOPE = "ban-servers";

/**
 * Ban a player (mod+): reason, length (presets or a custom number of
 * minutes, hours or days) and the servers. A ban on every server also signs
 * the player out of the website; a ban on chosen servers is game only. From
 * a report (#2066) it names the player, starts with a reason and saves the
 * report's number.
 */
export function BanDialog({
	open,
	onOpenChange,
	userId,
	onDone,
	player,
	reason: initialReason = "",
	reportNumber,
}: {
	onDone: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	/** Shown in the window, where the page behind it is not the player's. */
	player?: { avatar: string; name: string; steamId: string };
	/** The reason it opens with; staff can change it. */
	reason?: string;
	/** The report the ban is given from. */
	reportNumber?: number;
	userId: string;
}) {
	const id = useId();
	const [reason, setReason] = useState(initialReason);
	const [length, setLength] = useState<BanLength>("0");
	const [amount, setAmount] = useState("");
	const [unit, setUnit] = useState<BanUnit>("hours");
	const [allServers, setAllServers] = useState(true);
	const [picked, setPicked] = useState<string[]>([]);
	const form = useFormErrors();
	const minutes = banMinutes(length, amount, unit);
	const mutation = useMutation({
		mutationFn: () =>
			api.post(`/api/admin/users/${userId}/ban`, {
				expiresInMinutes: minutes ?? undefined,
				reason: reason.trim(),
				reportNumber,
				servers: scopeValue(allServers, picked),
			}),
		onError: (e) => toast.error(errorMessage(e)),
		onSuccess: () => {
			toast.success(
				allServers ? "Player banned" : "Player banned on the chosen servers"
			);
			setReason("");
			onOpenChange(false);
			onDone();
		},
	});
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				{/* useFormErrors: Ban stays enabled; a missing answer is explained
				    inline and focused instead of a silently disabled button. */}
				<form
					className="grid gap-4"
					noValidate
					onSubmit={form.onSubmit(
						() => mutation.mutate(),
						() => ({
							[CUSTOM]:
								length === "custom" ? customLengthProblem(amount, unit) : null,
							[REASON]: reason.trim() ? null : "Give a reason.",
							[SCOPE]: scopeProblem(allServers, picked),
						})
					)}
				>
					<DialogHeader>
						<DialogTitle>Ban user</DialogTitle>
						<DialogDescription>
							The ban and its reason stay in the ban history and the staff audit
							log. Online game servers check their players at once.
						</DialogDescription>
					</DialogHeader>
					{player ? (
						<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-tint p-3">
							<Person
								avatar={player.avatar}
								id={userId}
								name={player.name || "No name"}
								steamId={player.steamId}
								sub={player.steamId}
							/>
							{reportNumber ? (
								<span className="text-muted-foreground text-sm tabular-nums">
									For report #{reportNumber}
								</span>
							) : null}
						</div>
					) : null}
					<Field>
						<FieldLabel htmlFor={REASON}>Reason</FieldLabel>
						<Textarea
							id={REASON}
							maxLength={500}
							onChange={(e) => {
								setReason(e.target.value);
								form.clear(REASON);
							}}
							rows={3}
							value={reason}
							{...form.invalid(REASON)}
						/>
						{form.error(REASON)}
					</Field>
					<Field>
						<FieldLabel htmlFor={`${id}-length`}>Duration</FieldLabel>
						<SimpleSelect
							id={`${id}-length`}
							onChange={(next) => {
								setLength(next);
								form.clear(CUSTOM);
							}}
							options={BAN_LENGTHS}
							value={length}
						/>
					</Field>
					{length === "custom" ? (
						<Field>
							<FieldLabel htmlFor={CUSTOM}>Custom duration</FieldLabel>
							<div className="grid grid-cols-[1fr_auto] gap-2">
								<Input
									className="tabular-nums"
									id={CUSTOM}
									inputMode="numeric"
									min={1}
									onChange={(e) => {
										setAmount(e.target.value);
										form.clear(CUSTOM);
									}}
									type="number"
									value={amount}
									{...form.invalid(CUSTOM)}
								/>
								<SimpleSelect
									aria-label="Unit"
									id={`${id}-unit`}
									onChange={(next) => {
										setUnit(next);
										form.clear(CUSTOM);
									}}
									options={BAN_UNITS}
									value={unit}
								/>
							</div>
							{form.error(CUSTOM) ?? (
								<FieldDescription>Up to 10 years.</FieldDescription>
							)}
						</Field>
					) : null}
					<Field>
						<FieldLabel id={SCOPE}>Servers</FieldLabel>
						<ServerScopePicker
							all={allServers}
							allHint="Every game server, and the player is locked out of the website and cannot trade."
							error={form.error(SCOPE)}
							idPrefix={`${id}-scope`}
							onAllChange={(all) => {
								setAllServers(all);
								form.clear(SCOPE);
							}}
							onPickedChange={(next) => {
								setPicked(next);
								form.clear(SCOPE);
							}}
							picked={picked}
							someHint="Game only: kicked from the ticked modes and servers, the website stays open."
						/>
					</Field>
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button
							busy={mutation.isPending}
							type="submit"
							variant="destructive"
						>
							Ban
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
