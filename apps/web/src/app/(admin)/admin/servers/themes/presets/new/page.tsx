import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { PresetEditor } from "@/components/servers/admin/themes/preset-editor";

export const metadata: Metadata = {
	title: "New map theme preset · Servers admin",
};

/** Mix a map theme; `from` is the theme or preset it starts from. */
export default async function Page({
	searchParams,
}: {
	searchParams: Promise<{ from?: string | string[] }>;
}) {
	await requireAdminRole("admin", "/admin/servers/themes/presets/new");
	const { from } = await searchParams;
	return <PresetEditor from={typeof from === "string" ? from : ""} />;
}
