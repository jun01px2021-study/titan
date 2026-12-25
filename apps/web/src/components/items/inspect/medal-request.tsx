"use client";

import type { ItemHistory } from "@hype/contracts/item-history";
import { medalIdOfFunction } from "@hype/contracts/medal-items";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import {
	type BadgeSheetRequest,
	openBadgeWindow,
} from "@/components/badges/badge-window-store";
import { INVENTORY_KEY } from "@/components/inventory/hooks";
import { medalItemRequest } from "@/components/inventory/medal-inspect";
import type { MedalSources } from "@/components/inventory/medals/medal-catalog";
import { useProfileMedals } from "@/components/social/use-profile-medals";
import { CopyLevel, CopyStyles } from "@/components/styles/copy-styles";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import type { PreviewItem } from "../preview/preview-data";

const STALE_MS = 5 * 60_000;

/** Signed out, or a private holder: every medal, and nobody's progress. */
const NOBODY: MedalSources = {
	flair: null,
	levels: null,
	progress: null,
	seasonList: [],
	seasons: null,
	tierOnly: true,
	years: null,
};

/** Who holds the copy of a place that only knows its serial. */
function useHolder(serial: number | null) {
	const { data, isPending } = useQuery({
		enabled: serial !== null,
		queryFn: () => api.get<ItemHistory>(`/api/items/history/${serial}`),
		queryKey: [...INVENTORY_KEY, "holder", serial],
		retry: false,
		staleTime: STALE_MS,
	});
	return {
		asking: serial !== null && isPending,
		holder: data?.state.holder ?? null,
	};
}

/** Whose medals the view shows: the copy's holder's, else the viewer's own. */
function useOwner({ copyId, serial }: PreviewItem) {
	const { data: me, isPending } = useMe();
	const { asking, holder } = useHolder(copyId ? null : (serial ?? null));
	const own = me?.user.steamId ?? null;
	// A private holder has no name and no id: the medals without progress.
	const steamId = holder ? holder.steamId : own;
	return {
		asking: asking || isPending,
		steamId,
		who: steamId === own ? "You" : (holder?.name ?? ""),
	};
}

/** The medal's view, once all it is worked out from is read. */
function useMedalRequest(item: PreviewItem): {
	reading: boolean;
	request: BadgeSheetRequest | null;
} {
	const { asking, steamId, who } = useOwner(item);
	const { failed, sources } = useProfileMedals(
		steamId ?? "",
		Boolean(steamId) && !asking
	);
	const id = medalIdOfFunction(item.function);
	if (asking || !id) {
		return { reading: asking, request: null };
	}
	if (!steamId) {
		return { reading: false, request: medalItemRequest(id, NOBODY, "") };
	}
	const { copyId } = item;
	return {
		reading: !(sources || failed),
		// Without the levels, a medal the player has would read as not earned.
		request: sources?.levels
			? medalItemRequest(
					id,
					sources,
					who,
					copyId
						? {
								after: <CopyLevel copyId={copyId} />,
								extra: <CopyStyles copyId={copyId} />,
							}
						: undefined
				)
			: null,
	};
}

/**
 * Behind the Inspect button of a medal's popover (#2037): reads what the medal
 * view needs, and opens it once the button is pressed. In a chunk of its own,
 * mounted when the button is reached: it brings the medals and their art.
 */
export function MedalRequest({
	item,
	onDone,
	pressed,
}: {
	item: PreviewItem;
	/** The view is open (true), or the medal could not be read. */
	onDone: (opened: boolean) => void;
	pressed: boolean;
}) {
	const { reading, request } = useMedalRequest(item);
	useEffect(() => {
		if (!pressed || reading) {
			return;
		}
		if (!request) {
			toast.error("This medal did not load. Try again in a moment.");
		}
		onDone(request !== null);
		if (request) {
			openBadgeWindow(request);
		}
	}, [onDone, pressed, reading, request]);
	return null;
}
