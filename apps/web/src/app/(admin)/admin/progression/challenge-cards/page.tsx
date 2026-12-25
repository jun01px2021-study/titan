import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminAccess } from "@/components/admin/require-role";
import { CardAdminCards } from "@/components/challenges/admin-cards";

export const metadata: Metadata = { title: "Challenge cards" };

/** Challenge cards players made in the game (#111). */
export default async function ChallengeCardsAdminPage() {
	await requireAdminAccess(
		"challengeCards",
		"/admin/progression/challenge-cards"
	);
	return (
		<StaffPage
			description="Challenges players made in the game. Remove the bad ones."
			title="Challenge cards"
		>
			<CardAdminCards />
		</StaffPage>
	);
}
