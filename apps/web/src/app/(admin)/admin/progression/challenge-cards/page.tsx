import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { CardAdminCards } from "@/components/challenges/admin-cards";

export const metadata: Metadata = { title: "Challenge cards" };

/** Challenge cards players made in the game (#111). */
export default async function ChallengeCardsAdminPage() {
	await requireAdminRole("mod", "/admin/progression/challenge-cards");
	return (
		<StaffPage
			description="Challenges players made in the game. Remove a card with a bad name or a bad idea."
			title="Challenge cards"
		>
			<CardAdminCards />
		</StaffPage>
	);
}
