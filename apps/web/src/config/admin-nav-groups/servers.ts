import {
	ActivityIcon,
	FileTextIcon,
	PackageIcon,
	ServerIcon,
	SettingsIcon,
	TagIcon,
	TerminalIcon,
} from "lucide-react";

import { BALANCE_NAV_ITEM } from "@/components/servers/admin/balance/balance-nav";
import { HOSTS_NAV_ITEM } from "@/components/servers/admin/hosts/hosts-nav";
import { PLUGINS_NAV_ITEM } from "@/components/servers/admin/plugins/plugins-nav";
import { TEMPLATES_NAV_ITEM } from "@/components/servers/admin/templates/templates-nav";
import { THEMES_NAV_ITEM } from "@/components/servers/admin/themes/themes-nav";
import type { AdminNavGroup } from "@/config/admin-nav-types";

/** The servers themselves: what each one runs, does and has installed. */
export const SERVERS_NAV: AdminNavGroup = {
	icon: ServerIcon,
	items: [
		{
			description: "The list of servers and their access keys",
			href: "/admin/servers",
			icon: ServerIcon,
			minRole: "admin",
			title: "Game servers",
		},
		HOSTS_NAV_ITEM,
		TEMPLATES_NAV_ITEM,
		PLUGINS_NAV_ITEM,
		BALANCE_NAV_ITEM,
		THEMES_NAV_ITEM,
		{
			description: "The commands players see on /commands",
			href: "/admin/servers/commands",
			icon: TerminalIcon,
			keywords: "commands",
			minRole: "mod",
			title: "Chat commands",
		},
		{
			description: "Who joined lately, and requests to fill a server",
			href: "/admin/servers/logs",
			icon: FileTextIcon,
			keywords: "server logs seed requests connects",
			minRole: "mod",
			title: "Server joins",
		},
		{
			description: "Run a command on a game server",
			href: "/admin/servers/rcon",
			icon: TerminalIcon,
			keywords: "rcon remote command console",
			minRole: "admin",
			title: "Remote commands",
		},
		{
			description: "The Titan version each server runs",
			href: "/admin/servers/builds",
			icon: PackageIcon,
			keywords: "builds",
			minRole: "mod",
			title: "Server versions",
		},
		{
			description: "The version every server should run",
			href: "/admin/servers/version",
			icon: TagIcon,
			keywords: "version versioning",
			minRole: "root",
			title: "Required version",
		},
		{
			description: "How each server talks to the site, and blocking one",
			href: "/admin/servers/game-api",
			icon: ActivityIcon,
			keywords: "game api",
			minRole: "admin",
			title: "Server connections",
		},
		{
			description: "Discord posts, downloads, filling servers, welcome boost",
			href: "/admin/servers/config",
			icon: SettingsIcon,
			keywords: "general settings",
			minRole: "root",
			title: "Server settings",
		},
	],
	title: "Game servers",
};
