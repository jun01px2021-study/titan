import { STAFF_BOARD_PATH } from "@hype/contracts/staff-board";
import type { Metadata } from "next";

import { Board } from "@/components/admin/board/board";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Board" };

/** Everything that is left to do, from every source, in one place (mod+, #497). */
export default async function BoardPage() {
	await requireAdminRole("mod", STAFF_BOARD_PATH);
	return (
		<StaffPage
			description="Open GitHub issues, reported forum threads, support and Discord in one place. A card is moved where its own page would change it."
			title="Board"
		>
			<Board />
		</StaffPage>
	);
}
