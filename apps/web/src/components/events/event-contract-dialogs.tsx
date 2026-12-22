"use client";

// The two dialogs of the event form's Contracts step (#1148): the Workshop
// contract designer (#1003) and the host's own open contracts. They sit
// outside the event <form>, so nothing in them can submit it, and the form
// keeps what was typed. A half-made contract is kept too: closing the
// designer and opening it again goes on where the host left off.
import type {
	PlayerContractCreateResult,
	PlayerContractMine,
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
import { type ReactNode, useRef } from "react";

import { PickerShell } from "@/components/admin/pickers/picker-shell";
import { ContractDesigner } from "@/components/player-contracts/designer/designer";
import type { Draft } from "@/components/player-contracts/designer/draft";
import { useInvalidateMe, useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import {
	contractLine,
	type EventContractDialog,
} from "./event-contracts-field";

const OPTIONS_KEY = ["player-contracts", "options"];
const MINE_KEY = ["player-contracts", "mine"];
const OPEN_STATUSES = new Set(["live", "pending"]);

const Note = ({ children }: { children: ReactNode }) => (
	<p className="rounded-lg bg-tint p-3 text-muted-foreground text-sm">
		{children}
	</p>
);

function LoadFailed({ onRetry }: { onRetry: () => void }) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-tint p-3">
			<p className="text-muted-foreground text-sm">
				This did not load. Check your connection.
			</p>
			<Button onClick={onRetry} size="sm" type="button" variant="outline">
				Try again
			</Button>
		</div>
	);
}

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

/** The host's own open contracts that are not on the event yet. */
function MyContracts({
	linked,
	onPick,
}: {
	linked: string[];
	onPick: (contract: PlayerContractSummary) => void;
}) {
	const mine = useQuery({
		queryFn: () => api.get<PlayerContractMine>("/api/player-contracts/mine"),
		queryKey: MINE_KEY,
	});
	if (mine.isPending) {
		return <Note>Loading your contracts</Note>;
	}
	if (!mine.data) {
		return <LoadFailed onRetry={() => mine.refetch()} />;
	}
	const open = mine.data.items.filter(
		(c) => OPEN_STATUSES.has(c.status) && !linked.includes(c.id)
	);
	if (open.length === 0) {
		return (
			<Note>
				You have no other open contracts. Create one for this event instead.
			</Note>
		);
	}
	return (
		<ul className="max-h-80 space-y-1 overflow-y-auto">
			{open.map((contract) => (
				<li key={contract.id}>
					<button
						className="w-full rounded-lg p-2 text-left outline-none hover:bg-tint focus-visible:bg-tint focus-visible:ring-2 focus-visible:ring-ring"
						onClick={() => onPick(contract)}
						type="button"
					>
						<span className="block truncate font-semibold text-sm">
							{contract.name}
						</span>
						<span className="mt-0.5 block text-muted-foreground text-xs">
							{contractLine(contract)}
						</span>
					</button>
				</li>
			))}
		</ul>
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
	const options = useQuery({
		enabled: creating,
		queryFn: () =>
			api.get<PlayerContractOptions>("/api/player-contracts/options"),
		queryKey: OPTIONS_KEY,
	});
	// Both outlive the dialog: the unfinished draft, and the payment's key, so
	// paying again after a lost answer never pays twice.
	const draft = useRef<Draft | null>(null);
	const attempt = useAttemptKey();
	// The payment may answer after the dialog was closed.
	const shown = useRef(open);
	shown.current = open;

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
		</>
	);
}
