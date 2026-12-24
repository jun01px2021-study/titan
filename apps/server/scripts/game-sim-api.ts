// The API under test, in this process, with a restart.
import { serve } from "bun";

/* ---------------------------------- the API ---------------------------------- */

type App = Awaited<
	ReturnType<
		typeof import("../src/services/game/testing/setup")["setupGameTests"]
	>
>;

export class ApiHost {
	private port = 0;
	private server: ReturnType<typeof serve> | null = null;

	private readonly app: App;

	constructor(app: App) {
		this.app = app;
	}

	start() {
		this.server = serve({
			fetch: (req) => this.app.fetch(req),
			hostname: "127.0.0.1",
			port: this.port,
		});
		this.port = this.server.port ?? 0;
	}

	async stop() {
		await this.server?.stop(true);
		this.server = null;
	}

	get url() {
		return `http://127.0.0.1:${this.port}`;
	}
}
