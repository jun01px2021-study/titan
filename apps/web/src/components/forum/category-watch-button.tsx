"use client";

import type {
	CategoryWatchResponse,
	WatchedCategories,
} from "@hype/contracts/forum";
import { Button } from "@hype/ui/components/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellIcon, BellRingIcon } from "lucide-react";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { TAP_AREA } from "@/lib/tap-area";
import { toast } from "@/lib/toast";

const WATCHED_KEY = ["forum", "watched-categories"] as const;

const withWatch = (
	{ ids }: WatchedCategories,
	id: string,
	watching: boolean
): WatchedCategories => {
	const others = ids.filter((other) => other !== id);
	return { ids: watching ? [...others, id] : others };
};

/** On a category's page: hear about its new threads (#1232). Signed in only. */
export function CategoryWatchButton({
	category: { id, name },
}: {
	category: { id: string; name: string };
}) {
	const queryClient = useQueryClient();
	const signedIn = Boolean(useMe().data);
	const watched = useQuery({
		enabled: signedIn,
		queryFn: () => api.get<WatchedCategories>("/api/forum/categories/watching"),
		queryKey: WATCHED_KEY,
		staleTime: 60_000,
	});
	const save = useInstantSave<boolean, CategoryWatchResponse>({
		failed: (watching) =>
			watching
				? `You are not watching ${name}`
				: `You are still watching ${name}`,
		onSaved: ({ watching }) => {
			toast.success(
				watching
					? `Watching ${name}. You hear about its new threads.`
					: `You no longer hear about new threads in ${name}.`
			);
		},
		refresh: () => {
			queryClient.invalidateQueries({ queryKey: WATCHED_KEY });
		},
		save: (watching) =>
			api.put<CategoryWatchResponse>(`/api/forum/categories/${id}/watch`, {
				watching,
			}),
		scope: [...WATCHED_KEY, id],
		views: [
			instantView<WatchedCategories, boolean>({
				queryKey: WATCHED_KEY,
				show: (d, watching) => withWatch(d, id, watching),
			}),
		],
	});
	// A failed first answer hides the button; a failed refresh keeps the last one.
	if (!signedIn || (watched.isError && !watched.data)) {
		return null;
	}
	const on = watched.data?.ids.includes(id) ?? false;
	return (
		<Button
			aria-pressed={on}
			className={TAP_AREA}
			// Held until the first answer, so the header does not jump.
			disabled={!watched.data}
			onClick={() => save.mutate(!on)}
			title={
				on
					? "Stop hearing about new threads in this category"
					: "Get a notification for each new thread in this category"
			}
			variant={on ? "secondary" : "outline"}
		>
			{on ? <BellRingIcon /> : <BellIcon />}
			{on ? "Watching" : "Watch"}
		</Button>
	);
}
