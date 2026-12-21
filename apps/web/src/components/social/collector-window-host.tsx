"use client";

import type { CollectorKind } from "@hype/contracts/collector-levels";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";

import { CollectorWindowContext } from "@/components/badges/collector-window-context";
import { useOpenedOnce } from "@/components/core/lazy-dialog";

/** The open track in the address: ?collector=items or ?collector=cards. */
export const COLLECTOR_PARAM = "collector";

const isKind = (value: string | null): value is CollectorKind =>
	value === "items" || value === "cards";

/** Mounted at the first open, so the profile carries none of its code. */
const CollectorWindow = dynamic(
	() => import("./collector-window").then((m) => m.CollectorWindow),
	{ ssr: false }
);

/**
 * The profile's collector window (#1212). Its item and card collector stats
 * (the level chips, the featured stat tiles) open it through the context; the
 * open track lives in the address, so Back closes it, Forward opens it again
 * and a shared link opens on it. The address changes through the history API
 * (Next keeps useSearchParams in step), so opening it never reloads the page.
 */
export function CollectorWindowHost({
	children,
	name,
	steamId,
}: {
	children: ReactNode;
	name: string;
	steamId: string;
}) {
	const params = useSearchParams();
	const pathname = usePathname();
	const raw = params.get(COLLECTOR_PARAM);
	const kind = isKind(raw) ? raw : null;
	// The last track stays drawn while the window closes.
	const [last, setLast] = useState<CollectorKind>(kind ?? "items");
	if (kind && kind !== last) {
		setLast(kind);
	}
	const mounted = useOpenedOnce(kind !== null);
	// Opened here: closing goes Back. Open on arrival (a shared link): closing
	// takes the track out of the address without leaving the page.
	const pushed = useRef<boolean>(false);

	const go = useCallback(
		(next: CollectorKind | null, push: boolean) => {
			const query = new URLSearchParams(params.toString());
			if (next === null) {
				query.delete(COLLECTOR_PARAM);
			} else {
				query.set(COLLECTOR_PARAM, next);
			}
			const search = query.toString();
			const href = `${pathname}${search ? `?${search}` : ""}${window.location.hash}`;
			if (push) {
				window.history.pushState(null, "", href);
			} else {
				window.history.replaceState(null, "", href);
			}
		},
		[params, pathname]
	);

	const open = useCallback(
		(next: CollectorKind) => {
			if (kind === null) {
				pushed.current = true;
				go(next, true);
			} else if (kind !== next) {
				go(next, false);
			}
		},
		[go, kind]
	);

	const close = useCallback(() => {
		if (pushed.current) {
			pushed.current = false;
			window.history.back();
		} else {
			go(null, false);
		}
	}, [go]);

	const opener = useMemo(() => ({ open, steamId }), [open, steamId]);
	return (
		<CollectorWindowContext.Provider value={opener}>
			{children}
			{mounted ? (
				<CollectorWindow
					kind={kind ?? last}
					name={name}
					onKind={(next) => go(next, false)}
					onOpenChange={(next) => {
						if (!next) {
							close();
						}
					}}
					open={kind !== null}
					steamId={steamId}
				/>
			) : null}
		</CollectorWindowContext.Provider>
	);
}
