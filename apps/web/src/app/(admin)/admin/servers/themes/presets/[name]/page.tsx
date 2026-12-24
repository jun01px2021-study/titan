import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { PresetEditor } from "@/components/servers/admin/themes/preset-editor";

export const metadata: Metadata = {
	title: "Map theme preset · Servers admin",
};

/** Change a preset. It counts on every server, so admins only, like the API. */
export default async function Page({
	params,
}: {
	params: Promise<{ name: string }>;
}) {
	const { name } = await params;
	await requireAdminRole("admin", `/admin/servers/themes/presets/${name}`);
	return <PresetEditor name={name} />;
}
