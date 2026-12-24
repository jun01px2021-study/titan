"use client";

import {
	type HostChange,
	isStoppingAction,
	POWER_LABELS,
	POWER_REASON_MAX,
	POWER_REASON_MIN,
	type PowerAction,
} from "@hype/contracts/staff-server-hosts";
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
import { Spinner } from "@hype/ui/components/spinner";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { api, errorMessage } from "@/lib/api-client";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { hostApi, useRefreshHost } from "./host-queries";

const REASON_ID = "power-reason";

const WHAT: Record<PowerAction, string> = {
	kill: "The game stops at once, without saving. Use it only when Stop does not work.",
	restart: "The game stops and starts again.",
	start: "The game starts.",
	stop: "The game stops until someone starts it again.",
};

/** Where the action goes when it is not the staff route. */
export interface PowerRoute {
	api: string;
	/** Who reads the reason. */
	note: string;
	onSent: () => void;
}

/** Asks before a power action; with players on, it needs a reason. */
export function PowerDialog({
	action,
	id,
	name,
	onClose,
	players,
	power: route,
}: {
	action: PowerAction | null;
	id: string;
	name: string;
	onClose: () => void;
	players: number;
	power?: PowerRoute;
}) {
	const refresh = useRefreshHost(id);
	const [reason, setReason] = useState("");
	const forced = action !== null && isStoppingAction(action) && players > 0;
	const short = forced && reason.trim().length < POWER_REASON_MIN;
	const power = useMutation({
		mutationFn: (next: PowerAction) =>
			api.post<HostChange>(route?.api ?? hostApi(id, "/power"), {
				action: next,
				force: forced,
				reason: reason.trim(),
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "The server did not take it")),
		onSuccess: ({ pending }, next) => {
			toast.success(
				pending
					? `${POWER_LABELS[next]}: ${name} is still working on it`
					: `${POWER_LABELS[next]}: sent to ${name}`
			);
			setReason("");
			onClose();
			if (route) {
				route.onSent();
			} else {
				refresh("status");
			}
		},
	});
	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			open={action !== null}
		>
			<DialogContent className="sm:max-w-md">
				{action ? (
					<form
						className="space-y-4"
						noValidate
						onSubmit={(e) => {
							e.preventDefault();
							if (!short) {
								power.mutate(action);
							}
						}}
					>
						<DialogHeader>
							<DialogTitle>
								{POWER_LABELS[action]} {name}?
							</DialogTitle>
							<DialogDescription>{WHAT[action]}</DialogDescription>
						</DialogHeader>
						{forced ? (
							<p className="rounded-lg bg-warning/15 p-3 text-sm">
								{countLabel(players, "player")} on the server now. They are
								dropped from the game.
							</p>
						) : null}
						<Field>
							<FieldLabel htmlFor={REASON_ID}>
								{forced ? "Reason" : "Reason (optional)"}
							</FieldLabel>
							<Input
								autoComplete="off"
								id={REASON_ID}
								maxLength={POWER_REASON_MAX}
								onChange={(e) => setReason(e.target.value)}
								placeholder="Plugin update"
								value={reason}
							/>
							<FieldDescription>
								{route?.note ?? "Goes in the staff log with your name."}
							</FieldDescription>
						</Field>
						<DialogFooter>
							<Button onClick={onClose} type="button" variant="outline">
								Cancel
							</Button>
							<Button
								busy={power.isPending}
								disabled={short}
								type="submit"
								variant={isStoppingAction(action) ? "destructive" : "default"}
							>
								{power.isPending ? <Spinner /> : null}
								{POWER_LABELS[action]}
							</Button>
						</DialogFooter>
					</form>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
