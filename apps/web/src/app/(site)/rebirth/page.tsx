import { REBIRTH_PATH, type RebirthStatus } from "@hype/contracts/rebirth";
import type { Metadata } from "next";

import { PrestigePanel } from "@/components/rebirth/prestige-panel";
import {
	RebirthBadges,
	RebirthRules,
} from "@/components/rebirth/rebirth-parts";
import { RebirthPerksPanel } from "@/components/rebirth/rebirth-perks";
import { RebirthView } from "@/components/rebirth/rebirth-view";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const ABOUT =
	"Start your level over for a permanent career XP boost and badges to collect.";

export const metadata: Metadata = pageMetadata({
	description: ABOUT,
	path: "/rebirth",
	title: "Rebirth",
});

export default async function RebirthPage() {
	const me = await getMe();
	const initial = me?.profile
		? await apiGetForPage<RebirthStatus>(REBIRTH_PATH, undefined, {
				callbackURL: "/rebirth",
			})
		: null;
	return (
		<PageContainer>
			<PageHeader description={ABOUT} title="Rebirth" />
			{initial ? (
				<RebirthView initial={initial} />
			) : (
				<div className="space-y-4">
					{me ? null : (
						<SignInRequired
							callbackURL="/rebirth"
							description="Sign in to see how far your next rebirth is."
							title="Sign in to rebirth"
						/>
					)}
					<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
						<div className="space-y-4">
							<RebirthRules />
							<RebirthPerksPanel />
							<PrestigePanel />
						</div>
						<RebirthBadges />
					</div>
				</div>
			)}
		</PageContainer>
	);
}
