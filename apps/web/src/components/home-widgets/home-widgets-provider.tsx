"use client";

import {
	NAV_LAYOUT_PATH,
	type NavLayout,
	type NavLayouts,
	navLayoutPath,
} from "@hype/contracts/nav-layout";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { useMe } from "@/hooks/use-me";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api-client";
import {
	type ArrangedWidgets,
	arrangeWidgets,
	newerLayout,
} from "@/lib/home-widgets";
import { editTime } from "@/lib/nav-layout";
import { toast } from "@/lib/toast";

/** Drags come in quick succession: the account gets the last one. */
const PUSH_DELAY_MS = 600;

interface HomeWidgetsState extends ArrangedWidgets {
	/** Applies an edit here at once and saves it on the account shortly after. */
	edit: (
		change: (layout: NavLayout | null, now: Date) => NavLayout | null
	) => void;
	/** The edit mode of the panel (desktop) and of the phone drawer. */
	editing: boolean;
	layout: NavLayout | null;
	setEditing: (editing: boolean) => void;
	signedIn: boolean;
}

const Ctx = createContext<HomeWidgetsState | null>(null);

/** Outside a provider (a page that only shows the panel): the default set. */
const SIGNED_OUT: HomeWidgetsState = {
	...arrangeWidgets(null),
	edit: () => undefined,
	editing: false,
	layout: null,
	setEditing: () => undefined,
	signedIn: false,
};

export function useHomeWidgets(): HomeWidgetsState {
	return useContext(Ctx) ?? SIGNED_OUT;
}

/**
 * The player's widget layout for the right panel and the phone drawer.
 * `initial`: the account's layout as the server read it for the first HTML
 * (null: default set, or signed out). The account's copy comes in with the
 * sidebar's (same query, components/site/nav-layout-provider.tsx); an edit made
 * here wins until a newer save arrives.
 */
export function HomeWidgetsProvider({
	children,
	initial,
	signedIn,
}: {
	children: ReactNode;
	initial: NavLayout | null;
	signedIn: boolean;
}) {
	const t = useT();
	const { data: me } = useMe();
	const owner = me?.user.id ?? null;
	const client = useQueryClient();
	const queryKey = useMemo(() => ["me", "nav-layout", owner], [owner]);
	const { data } = useQuery({
		enabled: Boolean(owner),
		queryFn: () => api.get<NavLayouts>(NAV_LAYOUT_PATH),
		queryKey,
		staleTime: 60_000,
	});
	const [local, setLocal] = useState<NavLayout | null>(null);
	const [editing, setEditing] = useState(false);
	const layout = signedIn
		? newerLayout(local, data ? data.home : initial)
		: null;
	const latest = useRef(layout);
	latest.current = layout;
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	const edit = useCallback<HomeWidgetsState["edit"]>(
		(change) => {
			const before = latest.current;
			const next = change(before, editTime(before));
			if (!(next && owner) || next === before) {
				return;
			}
			latest.current = next;
			setLocal(next);
			clearTimeout(timer.current);
			timer.current = setTimeout(async () => {
				try {
					const stored = await api.put<NavLayout>(navLayoutPath("home"), next);
					client.setQueryData<NavLayouts>(queryKey, (old) =>
						old ? { ...old, home: stored } : old
					);
				} catch {
					toast.error(
						t(
							"Your widgets did not save on your account. Try again in a moment."
						)
					);
				}
			}, PUSH_DELAY_MS);
		},
		[client, owner, queryKey]
	);

	const value = useMemo<HomeWidgetsState>(
		() => ({
			...arrangeWidgets(layout),
			edit,
			editing: editing && signedIn,
			layout,
			setEditing,
			signedIn,
		}),
		[edit, editing, layout, signedIn]
	);
	return <Ctx value={value}>{children}</Ctx>;
}
