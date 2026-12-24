"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";

import { SubNav } from "@/components/site/sub-nav";

import { consoleHref, consoleServersQuery } from "../console/console-queries";
import { exceptionsHref, serverFilesHref, serverHref } from "../server-links";

/** The tabs of one game server; the console only for staff who may read it. */
export function ServerTabs({ id }: { id: string }) {
	const pathname = usePathname();
	const { data } = useQuery(consoleServersQuery);
	const server = data?.servers.find((s) => s.id === id);
	return (
		<SubNav
			items={[
				{ exact: true, href: serverHref(id), title: "Overview" },
				{ href: exceptionsHref(id), title: "Exceptions" },
				{ href: serverFilesHref(id), title: "Files" },
				...(server
					? [
							{
								// Its address has the server's number, or its id.
								active: pathname.endsWith("/console"),
								href: consoleHref(server),
								title: "Live console",
							},
						]
					: []),
			]}
			label="Server"
		/>
	);
}
