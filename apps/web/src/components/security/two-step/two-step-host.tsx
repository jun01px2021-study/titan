"use client";

import {
	type ConfirmReason,
	TWO_STEP_QUIET_MINUTES,
} from "@hype/contracts/two-step";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useState, useSyncExternalStore } from "react";

import { useInvalidateMe } from "@/hooks/use-me";
import {
	type ConfirmRequest,
	currentConfirm,
	subscribeConfirm,
} from "@/lib/two-step-confirm";

import { ConfirmForm } from "./confirm-form";

const WHY: Record<ConfirmReason, string> = {
	always: "This action asks every time.",
	critical: `Important staff actions ask first. After this they stay quiet for ${TWO_STEP_QUIET_MINUTES} minutes.`,
	session: "Staff tools open after your second step, once per sign-in.",
};

const nothing = () => null;

/**
 * The one "Confirm it's you" dialog (#484), a drawer on a phone. The api
 * client asks through lib/two-step-confirm.ts and sends the refused request
 * again after a yes, so no page has to know about it.
 */
export function TwoStepHost() {
	const request = useSyncExternalStore(
		subscribeConfirm,
		currentConfirm,
		nothing
	);
	// The last question stays drawn while the dialog closes.
	const [shown, setShown] = useState<ConfirmRequest | null>(null);
	if (request && request !== shown) {
		setShown(request);
	}
	const invalidateMe = useInvalidateMe();
	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					request?.settle(false);
				}
			}}
			open={request !== null}
		>
			{shown ? (
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Confirm it's you</DialogTitle>
						<DialogDescription>{WHY[shown.details.reason]}</DialogDescription>
					</DialogHeader>
					<ConfirmForm
						action={shown.details.action}
						key={shown.id}
						methods={shown.details.methods}
						onConfirmed={() => {
							shown.settle(true);
							invalidateMe().catch(() => undefined);
						}}
					/>
				</DialogContent>
			) : null}
		</Dialog>
	);
}
