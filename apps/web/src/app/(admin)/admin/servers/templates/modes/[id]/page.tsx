import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { GameModePage } from "@/components/servers/admin/configs/game-mode-page";

export const metadata: Metadata = { title: "Game mode · Server templates" };

/** One game mode. Mods look; admins and up edit. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const me = await requireAdminRole(
		"mod",
		`/admin/servers/templates/modes/${id}`
	);
	if (!isObjectId(id)) {
		notFound();
	}
	return <GameModePage canEdit={hasRole(me.user.role, "admin")} id={id} />;
}
