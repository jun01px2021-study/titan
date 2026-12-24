import { parseConfigKey } from "@hype/contracts/staff-server-configs";
import { notFound, redirect } from "next/navigation";

import { configHref } from "@/components/servers/admin/server-links";

/** Old links to one config: each has its own page in Templates now (#1746). */
export default async function Page({
	params,
}: {
	params: Promise<{ key: string }>;
}) {
	const { key } = await params;
	if (!parseConfigKey(key)) {
		notFound();
	}
	redirect(configHref(key));
}
