"use client";

import type { StaffHunt, StaffHunts } from "@hype/contracts/hunt";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlusIcon, WalletCardsIcon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";

import { StatusPill, type Tone } from "@/components/admin/kit/status-pill";
import { EmptyState } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";
import { ItemImg } from "@/components/items/item-image";
import { prettyMap } from "@/components/servers/rotation-model";
import { QueryState } from "@/components/site/query-state";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { formatViewerDateTime } from "@/lib/utc";

import { Section, TableSkeleton } from "../shared";
import type { HuntDraftInput } from "./draft";

/* The form loads when it opens. */
const HuntForm = dynamic(() => import("./form").then((m) => m.HuntForm), {
	ssr: false,
});

const PATH = "/api/admin/hunts";
const KEY = ["admin", "hunts"] as const;
/** The cards of a hunt. */
const CARDS = 9;

const STATES: Record<StaffHunt["state"], { label: string; tone: Tone }> = {
	cancelled: { label: "Cancelled", tone: "neutral" },
	draft: { label: "Not started", tone: "wait" },
	running: { label: "Running", tone: "good" },
	won: { label: "Won", tone: "accent" },
};

/** Where a running hunt is, for staff only. */
function whereNow({ found, hidden, nextAt }: StaffHunt): string {
	if (hidden) {
		const place = `Card ${hidden.card} is on ${prettyMap(hidden.map)}`;
		return hidden.confirmedAt
			? `${place} since ${formatViewerDateTime(hidden.confirmedAt)}.`
			: `${place}. The server has not confirmed it yet.`;
	}
	if (found === CARDS) {
		return "All nine are found. Nobody has claimed the win yet.";
	}
	return nextAt
		? `Card ${found + 1} comes out ${formatViewerDateTime(nextAt)}, or soon after.`
		: `Card ${found + 1} comes out soon.`;
}

function Dates({ hunt }: { hunt: StaffHunt }) {
	const { endedAt, found, gapMinutes, startedAt, state, winner } = hunt;
	return (
		<div className="space-y-1 text-muted-foreground text-xs">
			<p>
				{found} of {CARDS} cards found, {gapMinutes} minutes between cards
			</p>
			{startedAt ? <p>Started {formatViewerDateTime(startedAt)}</p> : null}
			{endedAt ? <p>Ended {formatViewerDateTime(endedAt)}</p> : null}
			{state === "running" ? <p>{whereNow(hunt)}</p> : null}
			{winner ? (
				<p>
					Won by{" "}
					<Link
						className="font-medium text-foreground hover:underline"
						href={`/u/${winner.steamId}`}
					>
						{winner.name || winner.steamId}
					</Link>
				</p>
			) : null}
		</div>
	);
}

function DraftActions({
	anotherRuns,
	busy,
	hunt,
	onEdit,
	onStart,
}: {
	anotherRuns: boolean;
	busy: boolean;
	hunt: StaffHunt;
	onEdit: () => void;
	onStart: () => void;
}) {
	return (
		<>
			<ConfirmButton
				busy={busy}
				className="h-10 px-4"
				confirmLabel="Start"
				description="Players see it at once, and the first card goes to a server. The name, the prize and the time between cards can't change after that."
				disabled={anotherRuns || !hunt.prize}
				label={`Start ${hunt.name}`}
				onConfirm={onStart}
				size="default"
				title={`Start ${hunt.name}?`}
				variant="default"
			>
				Start
			</ConfirmButton>
			<Button
				aria-label={`Edit ${hunt.name}`}
				className="h-10 px-4"
				onClick={onEdit}
				variant="secondary"
			>
				Edit
			</Button>
		</>
	);
}

function HuntRow({
	anotherRuns,
	busy,
	hunt,
	onCancel,
	onEdit,
	onStart,
}: {
	/** Another hunt runs, so this one can't start. */
	anotherRuns: boolean;
	busy: boolean;
	hunt: StaffHunt;
	onCancel: () => void;
	onEdit: () => void;
	onStart: () => void;
}) {
	const { name, prize, state } = hunt;
	const draft = state === "draft";
	const open = draft || state === "running";
	const { label, tone } = STATES[state];
	return (
		<li className="grid gap-3 rounded-2xl bg-card p-4">
			<div className="flex gap-4">
				{prize ? (
					<ItemImg
						alt=""
						className="size-16 shrink-0 object-contain"
						image={prize.image}
						preview={prize}
						quality={prize.quality}
						size={64}
					/>
				) : null}
				<div className="min-w-0 flex-1 space-y-2">
					<div className="flex flex-wrap items-center gap-2">
						<h3 className="break-words font-medium text-sm">{name}</h3>
						<StatusPill tone={tone}>{label}</StatusPill>
					</div>
					<p className="text-sm">
						{prize ? `Prize: ${prize.name}` : "No prize yet"}
					</p>
					<Dates hunt={hunt} />
				</div>
			</div>
			{draft && !prize ? (
				<p className="text-muted-foreground text-xs">
					Pick a prize before you start it.
				</p>
			) : null}
			{draft && anotherRuns ? (
				<p className="text-muted-foreground text-xs">
					Another hunt runs. This one can start when that one is over.
				</p>
			) : null}
			<div className="flex flex-wrap items-center gap-2">
				{draft ? (
					<DraftActions
						anotherRuns={anotherRuns}
						busy={busy}
						hunt={hunt}
						onEdit={onEdit}
						onStart={onStart}
					/>
				) : null}
				{state === "running" ? (
					<Button
						className="h-10 px-4"
						nativeButton={false}
						render={<Link href="/hunt" />}
						variant="secondary"
					>
						Open page
					</Button>
				) : null}
				{open ? (
					<ConfirmButton
						busy={busy}
						className="h-10 px-4"
						confirmLabel="Cancel the hunt"
						description={
							draft
								? "It never starts. It stays in this list as cancelled."
								: "It ends without a winner and nobody gets the prize. Players keep the cards they found. You can't start it again."
						}
						destructive
						label={`Cancel ${name}`}
						onConfirm={onCancel}
						size="default"
						title={`Cancel ${name}?`}
						variant="ghost"
					>
						Cancel hunt
					</ConfirmButton>
				) : null}
			</div>
		</li>
	);
}

/** Every hunt, newest first, with everything staff can do (#387). */
export function HuntsManager() {
	const queryClient = useQueryClient();
	/** The hunt in the form, "new" for an empty one, null while it is shut. */
	const [open, setOpen] = useState<StaffHunt | "new" | null>(null);
	const query = useQuery({
		queryFn: () => api.get<StaffHunts>(PATH),
		queryKey: KEY,
	});
	const failed = (error: unknown) => {
		toast.error(errorMessage(error));
		// Other staff may have started or changed it.
		queryClient.invalidateQueries({ queryKey: KEY });
	};
	const done = (answer: StaffHunts, message: string) => {
		// Every change answers the whole list.
		queryClient.setQueryData(KEY, answer);
		toast.success(message);
	};
	const save = useMutation({
		mutationFn: ({
			input,
			number,
		}: {
			input: HuntDraftInput;
			number?: number;
		}) =>
			number === undefined
				? api.post<StaffHunts>(PATH, input)
				: api.patch<StaffHunts>(`${PATH}/${number}`, input),
		onError: failed,
		onSuccess: (answer) => {
			setOpen(null);
			done(answer, "Saved. Players see it when you start it.");
		},
	});
	const step = useMutation({
		mutationFn: ({ number, to }: { number: number; to: "cancel" | "start" }) =>
			api.post<StaffHunts>(`${PATH}/${number}/${to}`),
		onError: failed,
		onSuccess: (answer, { to }) => {
			done(answer, to === "start" ? "The hunt has started." : "Cancelled.");
			// The public page and the menu row read this one.
			queryClient.invalidateQueries({ queryKey: ["hunt"] });
		},
	});
	const hunts = query.data?.hunts ?? [];
	const running = hunts.find(({ state }) => state === "running");
	const editing = open === "new" || open === null ? undefined : open;
	return (
		<Section
			actions={
				<Button
					className="h-10 px-4"
					disabled={query.data === undefined}
					onClick={() => setOpen("new")}
				>
					<PlusIcon aria-hidden /> New hunt
				</Button>
			}
			description="Newest first. One hunt runs at a time. Times are on your own clock."
			title="Hunts"
		>
			<QueryState
				empty={
					<EmptyState
						hint="Give one a name and a prize, then start it when you are ready."
						icon={WalletCardsIcon}
						title="No hunts"
					/>
				}
				error={query.data ? null : query.error}
				errorTitle="Couldn't load the hunts"
				isEmpty={hunts.length === 0}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<TableSkeleton />}
			>
				<ul className="grid gap-2">
					{hunts.map((hunt) => (
						<HuntRow
							anotherRuns={running !== undefined}
							busy={step.isPending && step.variables.number === hunt.number}
							hunt={hunt}
							key={hunt.number}
							onCancel={() =>
								step.mutate({ number: hunt.number, to: "cancel" })
							}
							onEdit={() => setOpen(hunt)}
							onStart={() => step.mutate({ number: hunt.number, to: "start" })}
						/>
					))}
				</ul>
			</QueryState>
			{open ? (
				<HuntForm
					busy={save.isPending}
					hunt={editing}
					key={editing?.number ?? "new"}
					onClose={() => setOpen(null)}
					onSave={(input) => save.mutate({ input, number: editing?.number })}
					prizes={query.data?.prizes ?? []}
				/>
			) : null}
		</Section>
	);
}
