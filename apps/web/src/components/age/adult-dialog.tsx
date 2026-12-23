"use client";

import type { AgeStatus } from "@hype/contracts/age";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useState } from "react";
import { createRoot } from "react-dom/client";

import { AdultGateBody, type AdultGateFor } from "./adult-gate";

function AdultDialog({
	what,
	onClose,
}: {
	what: AdultGateFor;
	onClose: (age: AgeStatus | null) => void;
}) {
	const [open, setOpen] = useState(true);
	const close = (age: AgeStatus | null) => {
		setOpen(false);
		onClose(age);
	};
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					close(null);
				}
			}}
			open={open}
		>
			<DialogContent className="max-md:max-h-[50dvh]">
				<DialogHeader>
					<DialogTitle>
						{what === "arcade"
							? "Confirm you are 18 or older"
							: "Confirm you are 18 or older to pay by card"}
					</DialogTitle>
				</DialogHeader>
				<AdultGateBody for={what} onAnswered={close} />
			</DialogContent>
		</Dialog>
	);
}

/**
 * The 18+ question before a card payment or a chest, as a dialog of its own (a
 * drawer on phones), mounted only when one needs it (adult-check.ts).
 * Resolves with the stored answer, or null when closed without one.
 */
export function askAdult(what: AdultGateFor): Promise<AgeStatus | null> {
	return new Promise((resolve) => {
		const host = document.createElement("div");
		document.body.append(host);
		const root = createRoot(host);
		let closed = false;
		root.render(
			<AdultDialog
				onClose={(age) => {
					if (closed) {
						return;
					}
					closed = true;
					resolve(age);
					// After the closing animation.
					window.setTimeout(() => {
						root.unmount();
						host.remove();
					}, 400);
				}}
				what={what}
			/>
		);
	});
}
