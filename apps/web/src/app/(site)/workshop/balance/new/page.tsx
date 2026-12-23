// Suggest a weapon change for the x1000 servers (#1706).
// `?weapon=<id>` starts with that weapon.
import type { BalanceLive } from "@hype/contracts/balance/suggestions";
import type { Metadata } from "next";

import { SuggestForm } from "@/components/balance/suggestions/suggest-form";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { apiGet } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	...NOINDEX,
	description:
		"Suggest new stats for a weapon of Titan's x1000 servers and let players vote on it.",
	title: "Suggest a weapon change",
};

const PATH = "/workshop/balance/new";
const LIST = "x1000";

export default async function SuggestWeaponChangePage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const { weapon } = await searchParams;
	const weaponId = typeof weapon === "string" && weapon ? weapon : null;
	const me = await getMe();
	if (!me?.profile) {
		return (
			<PageContainer className="max-w-4xl">
				<SignInRequired
					callbackURL={
						weaponId ? `${PATH}?weapon=${encodeURIComponent(weaponId)}` : PATH
					}
					description="Sign in with Steam to suggest a weapon change."
				/>
			</PageContainer>
		);
	}
	const live = await apiGet<BalanceLive>(`/api/balance/${LIST}`);
	return (
		<PageContainer className="max-w-4xl">
			<BackLink href="/workshop/balance">Weapon balance votes</BackLink>
			<PageHeader
				description="Pick a weapon of the x1000 servers and change what it does. Players vote on it, then staff decide."
				title="Suggest a weapon change"
			/>
			<SuggestForm list={LIST} live={live} weaponId={weaponId} />
		</PageContainer>
	);
}
