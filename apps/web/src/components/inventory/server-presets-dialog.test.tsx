/// <reference types="bun" />
// The list behind "Servers" on the Loadout (#169): every server with the
// preset it uses, also one that is down.
import { expect, test } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import { createQueryClient } from "@/components/providers";
import type { BrowserResponse, ServerView } from "@/components/servers/types";
import { serverBrowserKey } from "@/lib/live/query-keys";

import { ServerPresets } from "./server-presets-dialog";
import type { LoadoutResponse } from "./types";
import { LOADOUT_KEY } from "./use-loadout";

const server = (serverId: string, alias: string) =>
	({
		address: "192.0.2.1:27015",
		alias,
		countryId: "us",
		flagId: "us",
		id: alias,
		live: false,
		nodeId: "",
		region: "us",
		serverId,
		state: null,
		tags: [],
	}) as unknown as ServerView;

const BROWSER = {
	servers: [server("a1", "Dustbowl"), server("b2", "Badwater")],
} as unknown as BrowserResponse;

const render = (serverPresets?: Record<string, number>) => {
	const client = createQueryClient({ me: null });
	const loadout: LoadoutResponse = {
		activePreset: 0,
		presets: [],
		serverPresets,
	};
	client.setQueryData(LOADOUT_KEY, loadout);
	client.setQueryData(serverBrowserKey(""), BROWSER);
	return renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<ServerPresets />
		</QueryClientProvider>
	);
};

const count = (html: string, text: string) => html.split(text).length - 1;

test("every server is listed and uses the current preset until one is picked", () => {
	const html = render();
	expect(html).toContain('aria-label="Preset on Dustbowl"');
	expect(html).toContain('aria-label="Preset on Badwater"');
	expect(count(html, "Current preset")).toBe(2);
});

test("a server with its own preset shows it, the others do not change", () => {
	const html = render({ b2: 2 });
	expect(count(html, "Preset C")).toBe(1);
	expect(count(html, "Current preset")).toBe(1);
});
