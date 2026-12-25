"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import { preloadChunk, useOpenedOnce } from "@/components/core/lazy-dialog";
import { useBackCloses } from "@/hooks/use-back-closes";

import {
	type BadgeWindowRequest,
	onBadgeWindowOpen,
} from "./badge-window-store";

const loadWindow = () => import("./badge-window");
/** Mounted at the first open, so pages carry none of its code. */
const BadgeWindow = dynamic(() => loadWindow().then((m) => m.BadgeWindow), {
	ssr: false,
});
const preloadWindow = preloadChunk(loadWindow);

/**
 * The one badge window (#773). Mount once, inside the query client; every
 * badge that opens it calls openBadgeWindow (badge-window-store.ts).
 */
export function BadgeWindowHost() {
	const [open, setOpen] = useState(false);
	const [request, setRequest] = useState<BadgeWindowRequest | null>(null);
	const mounted = useOpenedOnce(open);
	useBackCloses(open, () => setOpen(false), "titanBadgeWindow");
	useEffect(
		() =>
			onBadgeWindowOpen((next) => {
				setRequest(next);
				setOpen(true);
			}, preloadWindow),
		[]
	);
	return mounted && request ? (
		<BadgeWindow onOpenChange={setOpen} open={open} request={request} />
	) : null;
}
