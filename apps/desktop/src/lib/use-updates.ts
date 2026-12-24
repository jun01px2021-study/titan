// The latest updates of titan.tf for Home (#1962): the same list as the
// website's Updates page, without the ones staff keep off the launcher.
import type { UpdatesPage } from "@hype/contracts/updates";
import { useQuery } from "@tanstack/react-query";

import { launcherFetch } from "../site/platform";
import { keys } from "./keys";

const FRESH_MS = 5 * 60_000;

async function readUpdates(): Promise<UpdatesPage["items"]> {
	const answer = await launcherFetch("/api/updates?place=launcher");
	if (!answer.ok) {
		throw new Error("The updates did not load.");
	}
	const { items } = (await answer.json()) as UpdatesPage;
	return items;
}

export const useUpdates = () =>
	useQuery({
		queryFn: readUpdates,
		queryKey: keys.updates,
		refetchInterval: FRESH_MS,
		staleTime: FRESH_MS,
	});
