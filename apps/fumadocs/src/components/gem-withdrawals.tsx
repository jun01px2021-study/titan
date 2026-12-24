"use client";

import { switchesFrom } from "@hype/contracts/feature-switches";
import {
	GEM_WITHDRAWAL_PAGE,
	GEM_WITHDRAWAL_TEXT,
} from "@hype/contracts/gem-withdrawals";
import { type ReactNode, useEffect, useState } from "react";

import { siteHref } from "@/lib/shared";

/** Give up on the request after five seconds. */
const TIMEOUT_MS = 5000;

async function readJson(path: string): Promise<unknown> {
	const res = await fetch(siteHref(path), {
		headers: { accept: "application/json" },
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	return res.ok ? await res.json() : null;
}

/**
 * The text in it says that gems cannot be withdrawn, and gives way to how it
 * works while the trade bot takes orders of TF2 items (titantf/titan#524).
 * Docs pages are built ahead of time, so the switch is read in the browser; a
 * failed read keeps the text as it is.
 */
export function GemWithdrawals({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false);

	useEffect(() => {
		let live = true;
		switchesFrom(readJson).then(({ withdraw }) => {
			if (live) {
				setOpen(withdraw);
			}
		});
		return () => {
			live = false;
		};
	}, []);

	if (!open) {
		return children;
	}
	return (
		<>
			<p>
				{GEM_WITHDRAWAL_TEXT.open} See{" "}
				<a href={siteHref(GEM_WITHDRAWAL_PAGE.href)}>
					{GEM_WITHDRAWAL_PAGE.title}
				</a>
				. {GEM_WITHDRAWAL_TEXT.rules}
			</p>
			<p>{GEM_WITHDRAWAL_TEXT.steps}</p>
		</>
	);
}
