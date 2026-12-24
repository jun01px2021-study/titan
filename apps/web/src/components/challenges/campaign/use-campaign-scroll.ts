"use client";

import {
	type RefObject,
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { useIsSample } from "@/components/site/skullet";

import { afterGone, drawnFirst, placeIn } from "./campaign-follow";
import type { Campaign } from "./campaign-model";
import {
	type Follower,
	followCampaigns,
	type Landing,
	queryNow,
} from "./follow-campaigns";

/** What the address asks for. */
export interface Asked {
	/** `?set=`, the campaign it names. */
	id: string | null;
	/** The whole query, to tell one address from another. */
	query: string;
}

const withMore = (
	set: ReadonlySet<string>,
	ids: readonly string[]
): ReadonlySet<string> =>
	ids.every((id) => set.has(id)) ? set : new Set([...set, ...ids]);

/**
 * The scroll through the campaigns (titan#1860): which one is in view, which
 * have their steps, and how a pick, a link and Back get to one.
 */
export function useCampaignScroll(
	campaigns: readonly Campaign[],
	asked: Asked
): {
	drawn: ReadonlySet<string>;
	pick: (id: string) => void;
	stack: RefObject<HTMLDivElement | null>;
	/** The campaign in view, null when none is listed. */
	viewed: string | null;
} {
	const ids = useMemo(() => campaigns.map((c) => c.set.id), [campaigns]);
	/** The samples of a page that still loads leave the address alone. */
	const sample = useIsSample();
	const stack = useRef<HTMLDivElement>(null);
	const follower = useRef<Follower | null>(null);
	const [viewed, setViewed] = useState(asked.id);
	const [near, setNear] = useState<ReadonlySet<string>>(
		() => new Set(drawnFirst(ids, asked.id))
	);
	const [landing, setLanding] = useState<Landing | null>(null);
	/** The first ones are always drawn, whatever the filters list. */
	const drawn = useMemo(() => withMore(near, ids.slice(0, 2)), [ids, near]);

	/** The page as it was drawn last. */
	const last = useRef<{ ids: readonly string[]; query: string | null }>({
		ids,
		query: null,
	});
	/** The campaign in view, as the scroll has it. */
	const seen = useRef<string | null>(null);
	/** The campaign the scroll itself put in the address. */
	const own = useRef<string | null>(null);
	/** One to go to as soon as the list has it. */
	const wanted = useRef<string | null>(null);
	/** Back or Forward changed the address. */
	const popped = useRef<boolean>(false);

	const go = useCallback(
		(id: string, offset: number, smooth: boolean) => {
			setNear((set) => withMore(set, drawnFirst(ids, id)));
			setViewed(id);
			setLanding({ id, offset, smooth });
		},
		[ids]
	);
	const pick = useCallback((id: string) => go(id, 0, true), [go]);

	useLayoutEffect(() => {
		if (sample || !stack.current) {
			return;
		}
		const following = followCampaigns(stack.current, {
			input: () => {
				wanted.current = null;
			},
			near: (more) => setNear((set) => withMore(set, more)),
			view: (id) => {
				seen.current = id;
				setViewed(id);
			},
			wrote: (id) => {
				own.current = id;
			},
		});
		follower.current = following;
		// A drawer has a history entry at the same address: nothing to do then.
		const onPop = () => {
			if (queryNow() !== last.current.query) {
				popped.current = true;
				following.release();
			}
		};
		window.addEventListener("popstate", onPop);
		return () => {
			window.removeEventListener("popstate", onPop);
			following.stop();
		};
	}, [sample]);

	// A new address wants the campaign it names, unless the scroll named it.
	useLayoutEffect(() => {
		follower.current?.sync(asked.query);
		if (last.current.query === asked.query || asked.query !== queryNow()) {
			return;
		}
		if (popped.current || asked.id !== own.current) {
			wanted.current = window.location.hash ? null : asked.id;
		}
		own.current = asked.id;
		popped.current = false;
	}, [asked.id, asked.query]);

	// Go to the one it wants, and never leave the viewer in one that is gone.
	useLayoutEffect(() => {
		const before = last.current;
		last.current = { ids, query: asked.query };
		const next = wanted.current;
		if (next && ids.includes(next)) {
			wanted.current = null;
			go(next, placeIn(window.history.state, next), false);
			return;
		}
		const gone = seen.current;
		const over = (stack.current?.getBoundingClientRect().top ?? 0) < 0;
		if (!(gone && over) || ids.includes(gone)) {
			return;
		}
		const filtered = before.query !== asked.query;
		const other = filtered ? ids[0] : afterGone(before.ids, ids, gone);
		if (other) {
			go(other, 0, false);
		}
	}, [asked.query, go, ids]);

	useLayoutEffect(() => {
		follower.current?.refresh(ids.filter((id) => !drawn.has(id)));
	}, [drawn, ids]);

	useLayoutEffect(() => {
		if (landing) {
			follower.current?.land(landing);
		}
	}, [landing]);

	return {
		drawn,
		pick,
		stack,
		viewed: viewed !== null && ids.includes(viewed) ? viewed : (ids[0] ?? null),
	};
}
