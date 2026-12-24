import {
	GEM_WITHDRAWAL_PAGE,
	GEM_WITHDRAWAL_TEXT,
} from "@hype/contracts/gem-withdrawals";
import Link from "next/link";

import { getFeatureSwitches } from "@/lib/feature-switches";

/**
 * What the Terms say about gems leaving the site (titantf/titan#524). It
 * follows the `withdraw` switch like the docs do, so the page is true before
 * withdrawals open, while they are open and when they are paused again.
 */
export async function GemWithdrawalTerms() {
	const { withdraw } = await getFeatureSwitches();
	if (!withdraw) {
		return (
			<li>Gems can be converted into credits. {GEM_WITHDRAWAL_TEXT.closed}</li>
		);
	}
	return (
		<>
			<li>
				Gems can be converted into credits. {GEM_WITHDRAWAL_TEXT.open} You order
				the items under{" "}
				<Link href={GEM_WITHDRAWAL_PAGE.href}>{GEM_WITHDRAWAL_PAGE.title}</Link>
				.
			</li>
			<li>{GEM_WITHDRAWAL_TEXT.steps}</li>
			<li>{GEM_WITHDRAWAL_TEXT.rules}</li>
		</>
	);
}
