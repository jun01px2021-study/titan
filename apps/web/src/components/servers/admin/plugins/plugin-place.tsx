import type {
	PluginServerSummary,
	ServerPlugin,
} from "@hype/contracts/staff-server-plugins";
import Link from "next/link";

import { pluginPlace } from "./plugin-model";

/** "On", or what has the plugin off, linked to the page that does. */
export function PluginPlace({
	plugin,
	server,
}: {
	plugin: ServerPlugin;
	server: PluginServerSummary;
}) {
	const { href, label } = pluginPlace(plugin, server);
	return href ? (
		<Link
			className="underline underline-offset-4 hover:text-foreground"
			href={href}
		>
			{label}
		</Link>
	) : (
		label
	);
}
