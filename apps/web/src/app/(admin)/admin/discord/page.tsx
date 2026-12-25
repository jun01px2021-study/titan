import type { DiscordChannelOption } from "@hype/contracts/admin";
import type { Metadata } from "next";
import { DiscordForm } from "@/components/admin/discord-form";
import { requireAdminAccess } from "@/components/admin/require-role";
import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";

export const metadata: Metadata = { title: "Discord announcements" };

/** Legacy discord.php / external/admin/discord.php. */
export default async function AdminDiscordPage() {
	await requireAdminAccess("discord", "/admin/discord");
	const { channels, defaultColor } = await apiGetForPage<{
		channels: DiscordChannelOption[];
		defaultColor: string;
	}>("/api/admin/discord/channels");
	return (
		<PageContainer>
			<PageHeader
				description="Post a message on the Discord server."
				title="Discord announcements"
			/>
			<AdminSettingsSearch>
				<DiscordForm channels={channels} defaultColor={defaultColor} />
			</AdminSettingsSearch>
		</PageContainer>
	);
}
