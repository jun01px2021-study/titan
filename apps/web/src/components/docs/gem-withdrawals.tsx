"use client";

import {
	GEM_WITHDRAWAL_PAGE,
	GEM_WITHDRAWAL_TEXT,
} from "@hype/contracts/gem-withdrawals";
import Link from "next/link";
import type { ReactNode } from "react";

import { useFeatureSwitches } from "@/hooks/use-feature-switches";

/**
 * `<GemWithdrawals>` in the docs (titantf/titan#524): the text in it says that
 * gems cannot be withdrawn, and gives way to how it works while the trade bot
 * takes orders of TF2 items. The docs app has its own copy
 * (apps/fumadocs/src/components/gem-withdrawals.tsx).
 */
export function GemWithdrawals({ children }: { children: ReactNode }) {
	const { withdraw } = useFeatureSwitches();
	if (!withdraw) {
		return children;
	}
	return (
		<>
			<p>
				{GEM_WITHDRAWAL_TEXT.open} See{" "}
				<Link href={GEM_WITHDRAWAL_PAGE.href}>{GEM_WITHDRAWAL_PAGE.title}</Link>
				. {GEM_WITHDRAWAL_TEXT.rules}
			</p>
			<p>{GEM_WITHDRAWAL_TEXT.steps}</p>
		</>
	);
}
