import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { AddSponsorshipButton } from "@/components/admin/sponsorships/sponsorship-editor";
import { SponsorshipList } from "@/components/admin/sponsorships/sponsorship-list";

export const metadata: Metadata = { title: "Creator videos" };

/**
 * Creator sponsorships (mod+, #1363): YouTube videos made on our servers,
 * their sponsor, server, amount, period and status. Their tickets stay the
 * conversation but are no longer in the Support tickets list.
 */
export default async function SponsorshipsPage() {
	await requireAdminRole("mod", "/admin/sponsorships");
	return (
		<StaffPage
			actions={<AddSponsorshipButton />}
			description="Videos creators made on our servers. Watch and answer each one right here. Approving one gives the creator the YouTuber tag."
			title="Creator videos"
		>
			<SponsorshipList />
		</StaffPage>
	);
}
