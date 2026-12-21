"use client";

import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { SearchIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { PickerShell } from "@/components/admin/pickers/picker-shell";
import { api } from "@/lib/api-client";

import type { ChallengeSetOption } from "./types";

const WHITESPACE_RE = /\s+/;

const packLabel = (pack: ChallengeSetOption) =>
	`${pack.category ? `${pack.category}: ` : ""}${pack.name}`;

/** What a search matches: the name, category, code and description. */
function matches(pack: ChallengeSetOption, q: string): boolean {
	if (!q) {
		return true;
	}
	const fields = [pack.name, pack.category, pack.code, pack.description];
	const text = fields.join(" ").toLowerCase();
	const words = q.toLowerCase().split(WHITESPACE_RE);
	return words.every((word) => text.includes(word));
}

function PackList({
	packs,
	loading,
	value,
	onPick,
}: {
	packs: ChallengeSetOption[];
	loading: boolean;
	value: string | null;
	onPick: (id: string) => void;
}) {
	const [text, setText] = useState("");
	const found = packs.filter((p) => matches(p, text.trim()));
	let body: ReactNode;
	if (loading) {
		body = <p className="p-2 text-muted-foreground text-sm">Loading packs</p>;
	} else if (packs.length === 0) {
		body = (
			<p className="rounded-lg bg-tint p-3 text-muted-foreground text-sm">
				There are no campaigns yet.
			</p>
		);
	} else if (found.length === 0) {
		body = (
			<p className="rounded-lg bg-tint p-3 text-muted-foreground text-sm">
				No pack matches that. Try a name, a category or a code.
			</p>
		);
	} else {
		body = (
			<ul className="max-h-80 space-y-1 overflow-y-auto">
				{found.map((pack) => (
					<li key={pack.id}>
						<button
							aria-pressed={pack.id === value}
							className="w-full rounded-lg p-2 text-left outline-none hover:bg-tint focus-visible:bg-tint focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-tint"
							onClick={() => onPick(pack.id)}
							type="button"
						>
							<span className="block truncate font-semibold text-sm">
								{packLabel(pack)}
							</span>
							{pack.description || pack.code ? (
								<span className="mt-0.5 line-clamp-2 text-muted-foreground text-xs">
									{pack.code ? (
										<span className="font-mono">{pack.code}</span>
									) : null}
									{pack.code && pack.description ? " · " : null}
									{pack.description}
								</span>
							) : null}
						</button>
					</li>
				))}
			</ul>
		);
	}
	return (
		<div className="space-y-3">
			<Input
				aria-label="Find a campaign by name, group or code"
				autoFocus
				onChange={(e) => setText(e.target.value)}
				placeholder="Name, category or code"
				type="search"
				value={text}
			/>
			{body}
		</div>
	);
}

/**
 * The campaign an event is tied to (staff): a search over every pack,
 * opening as a dialog on a computer and a bottom sheet on a phone.
 */
export function EventChallengeField({
	value,
	onChange,
}: {
	value: string | null;
	onChange: (id: string | null) => void;
}) {
	const [open, setOpen] = useState(false);
	const { data, isPending } = useQuery({
		queryFn: () =>
			api.get<{ items: ChallengeSetOption[] }>("/api/events/challenge-sets"),
		queryKey: ["events", "challenge-sets"],
	});
	const packs = data?.items ?? [];
	const chosen = value ? packs.find((p) => p.id === value) : undefined;
	let current = "None";
	if (value) {
		if (chosen) {
			current = packLabel(chosen);
		} else {
			current = isPending ? "Loading" : "A pack that is no longer listed";
		}
	}
	return (
		<div className="flex gap-2">
			<button
				className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-input px-3 text-left text-sm outline-none hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring"
				id="challenge"
				onClick={() => setOpen(true)}
				type="button"
			>
				<SearchIcon
					aria-hidden
					className="size-4 shrink-0 text-muted-foreground"
				/>
				<span
					className={value ? "truncate" : "truncate text-muted-foreground"}
					title={chosen?.description ?? undefined}
				>
					{current}
				</span>
			</button>
			{value ? (
				<Button
					className="shrink-0"
					onClick={() => onChange(null)}
					type="button"
					variant="outline"
				>
					Remove
				</Button>
			) : null}
			<PickerShell
				description="Search the campaigns by name, group or code."
				onOpenChange={setOpen}
				open={open}
				title="Choose a campaign"
			>
				<PackList
					loading={isPending}
					onPick={(id) => {
						onChange(id);
						setOpen(false);
					}}
					packs={packs}
					value={value}
				/>
			</PickerShell>
		</div>
	);
}
