// Every feature that waits behind a flag is on in the demo: its pages answer,
// and the page crawl (apps/web/e2e/crawl.spec.ts) checks them before players
// ever see them (#1424).
import {
	FEATURE_FLAG_KEYS,
	FEATURE_FLAGS,
} from "@hype/contracts/flag-registry";

import type { Seeder } from "../context";

export async function seedFlags(s: Seeder): Promise<void> {
	const admin = s.user("u01");
	for (const key of FEATURE_FLAG_KEYS) {
		if (!FEATURE_FLAGS[key].default) {
			await s.call(admin, "PUT", `/admin/flags/${key}`, { enabled: true });
		}
	}
}
