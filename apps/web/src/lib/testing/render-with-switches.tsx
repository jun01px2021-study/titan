// Server markup of a client tree with the switches the API answered, seeded
// the way the root layout does it (createQueryClient, components/providers.tsx),
// signed out unless `me` is given. `null` switches render as if no answer came:
// every switched section is held off. The router does nothing, as on the server.
import {
	FEATURE_SWITCH_KEYS,
	type FeatureSwitches,
} from "@hype/contracts/feature-switches";
import { QueryClientProvider } from "@tanstack/react-query";
import {
	AppRouterContext,
	type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { createQueryClient } from "@/components/providers";
import type { Me } from "@/lib/types";

/** Every switch set to `on`. */
export const allSwitches = (on: boolean): FeatureSwitches =>
	Object.fromEntries(
		FEATURE_SWITCH_KEYS.map((key) => [key, on])
	) as FeatureSwitches;

/** `node` rendered inside a query client seeded with `switches`. */
export function renderWithSwitches(
	node: ReactNode,
	switches: FeatureSwitches | null,
	me: Me | null = null
): string {
	const client = createQueryClient({
		me,
		switches: switches ?? undefined,
	});
	return renderToStaticMarkup(
		<AppRouterContext.Provider value={{} as AppRouterInstance}>
			<QueryClientProvider client={client}>{node}</QueryClientProvider>
		</AppRouterContext.Provider>
	);
}
