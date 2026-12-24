import { redirect } from "next/navigation";

import { ALL_SERVERS_HREF } from "@/components/servers/admin/server-links";

/** The old page of packs and configs: they are in Templates now (#1746). */
export default function Page() {
	redirect(ALL_SERVERS_HREF);
}
