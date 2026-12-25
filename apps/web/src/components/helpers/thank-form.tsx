"use client";

import { Input } from "@hype/ui/components/input";
import { Spinner } from "@hype/ui/components/spinner";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { MentionCandidate } from "@/components/core/mention-picker/use-mention-search";
import { RecentPlayerBody } from "@/components/core/recent-players";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api, errorMessage } from "@/lib/api-client";

import { ThankConfirm } from "./thank-confirm";
import { type Helpers, useThankHelper } from "./use-helpers";

const RESULTS = 8;

type Picked = Pick<MentionCandidate, "name" | "steamId">;

/** Find the player who helped you, by name. Empty: whom you met lately. */
export function ThankForm({ data }: { data: Helpers }) {
	const [text, setText] = useState("");
	const [picked, setPicked] = useState<Picked | null>(null);
	const [asking, setAsking] = useState(false);
	const q = useDebouncedValue(text.trim(), 300);
	const thank = useThankHelper();
	const search = useQuery({
		placeholderData: keepPreviousData,
		queryFn: ({ signal }) =>
			api.get<{ items: MentionCandidate[] }>(
				"/api/core/search/users",
				{ limit: RESULTS, q },
				{ signal }
			),
		queryKey: ["helpers", "search", q],
		staleTime: 60_000,
	});
	const thanked = new Set(data.thanks.map(({ player }) => player.steamId));
	const players = search.data?.items ?? [];
	const nobody = q !== "" && search.isSuccess && players.length === 0;
	return (
		<div className="space-y-2">
			<Input
				aria-label="Find the player who helped you"
				onChange={(event) => setText(event.target.value)}
				placeholder="Name of the player who helped you"
				type="search"
				value={text}
			/>
			{search.isError ? (
				<p className="px-2 text-destructive text-sm" role="alert">
					{errorMessage(search.error, "The search did not work. Try again.")}
				</p>
			) : null}
			{nobody ? (
				<p className="px-2 text-muted-foreground text-sm">
					No player with this name.
				</p>
			) : null}
			{players.length > 0 ? (
				<ul className="space-y-1">
					{players.map((player) => (
						<li key={player.steamId}>
							<button
								className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm outline-none hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60"
								disabled={thank.isPending || thanked.has(player.steamId)}
								onClick={() => {
									setPicked({ name: player.name, steamId: player.steamId });
									setAsking(true);
								}}
								type="button"
							>
								<RecentPlayerBody player={player} />
								{thank.isPending &&
								thank.variables.steamId === player.steamId ? (
									<Spinner className="text-muted-foreground" />
								) : (
									<span className="shrink-0 font-medium text-muted-foreground text-xs">
										{thanked.has(player.steamId) ? "Thanked" : "Thank"}
									</span>
								)}
							</button>
						</li>
					))}
				</ul>
			) : null}
			<ThankConfirm
				left={data.newcomer.left}
				name={picked?.name ?? "this player"}
				onConfirm={() => {
					if (picked) {
						thank.mutate(picked, { onSuccess: () => setText("") });
					}
				}}
				onOpenChange={setAsking}
				open={asking}
			/>
		</div>
	);
}
