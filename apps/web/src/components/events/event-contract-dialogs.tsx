"use client";

// The dialogs of the event form's Contracts step (#1148): the Workshop
// contract designer (#1003), the host's own open contracts, and the contracts
// of their past events to copy. They sit outside the event <form>, so nothing
// in them can submit it, and the form keeps what was typed. A half-made
// contract is kept too: closing the designer and opening it again goes on
// where the host left off, and a copy replaces it only when they say so.
import type {
	PlayerContractCreateResult,
	PlayerContractOptions,
	PlayerContractSummary,
} from "@hype/contracts/player-contracts";
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";

import { PickerShell } from "@/components/admin/pickers/picker-shell";
import { ContractDesigner } from "@/components/player-contracts/designer/designer";
import {
	type Draft,
	fromContract,
} from "@/components/player-contracts/designer/draft";
import { useInvalidateMe, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import {
	LoadFailed,
	MINE_KEY,
	MyContracts,
	Note,
	PastContracts,
} from "./event-contract-lists";
import type { EventContractDialog } from "./event-contracts-field";

const OPTIONS_KEY = ["player-contracts", "options"];

/** Wide on a computer, a bottom sheet of half the screen on a phone. */
function DesignerShell({
	children,
	onOpenChange,
	open,
}: {
	children: ReactNode;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	const phone = useIsMobile();
	if (phone) {
		return (
			<BottomSheet
				onOpenChange={onOpenChange}
				open={open}
				title="Create a contract"
			>
				<SheetBody className="px-4 pt-1 pb-4">{children}</SheetBody>
			</BottomSheet>
		);
	}
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-3xl lg:max-w-6xl">
				<DialogHeader>
					<DialogTitle>Create a contract</DialogTitle>
					<DialogDescription>
						Pick what players must do and pay the rewards up front. Your event
						stays as you left it.
					</DialogDescription>
				</DialogHeader>
				<div className="min-w-0">{children}</div>
			</DialogContent>
		</Dialog>
	);
}

export function EventContractDialogs({
	linked,
	onAdd,
	onOpenChange,
	open,
}: {
	/** Contract ids already on the event. */
	linked: string[];
	onAdd: (contract: PlayerContractSummary) => void;
	onOpenChange: (dialog: EventContractDialog | null) => void;
	open: EventContractDialog | null;
}) {
	const { data: me } = useMe();
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const creating = open === "create";
	const copying = open === "copy";
	const options = useQuery({
		enabled: creating || copying,
		queryFn: () =>
			api.get<PlayerContractOptions>("/api/player-contracts/options"),
		queryKey: OPTIONS_KEY,
	});
	// Both outlive the dialog: the unfinished draft, and the payment's key, so
	// paying again after a lost answer never pays twice.
	const draft = useRef<Draft | null>(null);
	const attempt = useAttemptKey();
	// The draft as it was handed to the designer: unchanged, it holds no work
	// of the host's, so the next one may take its place.
	const given = useRef<Draft | null>(null);
	/** A draft that waits for the host's word to replace their unfinished one. */
	const [waiting, setWaiting] = useState<Draft | null>(null);
	// The payment may answer after the dialog was closed.
	const shown = useRef(open);
	shown.current = open;

	const openDesigner = () => {
		setWaiting(null);
		onOpenChange("create");
	};
	const replaceDraft = (next: Draft) => {
		draft.current = next;
		given.current = next;
		openDesigner();
	};
	/** Opens the designer on a ready-made draft, asking first when one is unfinished. */
	const startFrom = (next: Draft) => {
		if (draft.current && draft.current !== given.current) {
			setWaiting(next);
			onOpenChange(null);
		} else {
			replaceDraft(next);
		}
	};

	const onCreated = ({ contract }: PlayerContractCreateResult) => {
		draft.current = null;
		onAdd(contract);
		if (shown.current === "create") {
			onOpenChange(null);
		}
		toast.success(
			contract.status === "live"
				? "Your contract is live. Save the event to link it."
				: "Your contract waits for staff review. Save the event to link it."
		);
		queryClient.invalidateQueries({ queryKey: OPTIONS_KEY });
		queryClient.invalidateQueries({ queryKey: MINE_KEY });
		invalidateMe();
	};

	const profile = me?.profile;
	let designer: ReactNode;
	if (profile && options.data) {
		designer = (
			<ContractDesigner
				author={{
					avatar: profile.avatar,
					name: profile.name,
					steamId: profile.steamId,
				}}
				embed={{
					attempt,
					draft: draft.current,
					onCreated,
					onDraftChange: (next) => {
						draft.current = next;
					},
					onFailed: (message) => {
						if (shown.current !== "create") {
							toast.error(`Your contract was not posted. ${message}`);
						}
					},
				}}
				from={null}
				options={options.data}
			/>
		);
	} else if (options.isError) {
		designer = <LoadFailed onRetry={() => options.refetch()} />;
	} else {
		designer = <Note>Loading the designer</Note>;
	}

	let past: ReactNode;
	if (options.data) {
		const offered = options.data;
		past = (
			<PastContracts
				onPick={(contract) => startFrom(fromContract(contract, offered))}
			/>
		);
	} else if (options.isError) {
		past = <LoadFailed onRetry={() => options.refetch()} />;
	} else {
		past = <Note>Loading your past events</Note>;
	}

	return (
		<>
			<DesignerShell
				onOpenChange={(next) => onOpenChange(next ? "create" : null)}
				open={creating}
			>
				{designer}
			</DesignerShell>
			<PickerShell
				description="Your contracts that are live or waiting for review."
				onOpenChange={(next) => onOpenChange(next ? "pick" : null)}
				open={open === "pick"}
				title="Add one of my contracts"
			>
				<MyContracts
					linked={linked}
					onPick={(contract) => {
						onAdd(contract);
						onOpenChange(null);
					}}
				/>
			</PickerShell>
			<PickerShell
				description="A copy is a new contract. You can change it first, then you pay for it like any other."
				onOpenChange={(next) => onOpenChange(next ? "copy" : null)}
				open={copying}
				title="Copy from a past event"
			>
				{past}
			</PickerShell>
			<PickerShell
				description="You have a contract you did not finish. The copy takes its place."
				onOpenChange={(next) => {
					if (!next) {
						setWaiting(null);
					}
				}}
				open={waiting !== null}
				title="Replace your unfinished contract?"
			>
				<div className="flex flex-wrap justify-end gap-2">
					<Button onClick={openDesigner} type="button" variant="outline">
						Go on with mine
					</Button>
					<Button
						onClick={() => waiting && replaceDraft(waiting)}
						type="button"
					>
						Replace it
					</Button>
				</div>
			</PickerShell>
		</>
	);
}
