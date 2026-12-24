// The GIF picker's key (#239). KLIPY is asked by the player's browser, never
// by this server: its terms forbid requests that go through ours. The key is
// made for that, so it is handed out, but only to signed-in players.
import type { GifConfig } from "@hype/contracts/gifs";

import { ENV } from "../../env.server";

interface GifEnv {
	KLIPY_API_KEY?: string;
}

/** What the config says; without a key GIFs are off everywhere. */
export function gifConfigFromEnv(env: GifEnv): GifConfig {
	const key = env.KLIPY_API_KEY?.trim() || null;
	return { enabled: key !== null, key };
}

let config: GifConfig | undefined;

export function gifConfig(): GifConfig {
	config ??= gifConfigFromEnv(ENV as GifEnv);
	return config;
}

/** Swap the config (tests); undefined goes back to the environment's. */
export function setGifConfig(next: GifConfig | undefined): void {
	config = next;
}
