// biome-ignore-all lint/suspicious/noNestedPromises: fire-and-forget HTTP calls with their own handlers, like ripext callbacks
// biome-ignore-all lint/suspicious/noUnnecessaryConditions: flags flip across awaits and timer callbacks
// The circuit breaker of one plugin model: Online / Degraded / Misconfigured,
// the cool-down and the half-open GET /ping probe.
import { realNow } from "./clock";
import type { ApiState, BoxStats, PluginBox } from "./plugin";
import type { PluginHttp } from "./plugin-http";
import { nowS, type PluginStore } from "./plugin-store";

const BREAKER_FAILURES = 5;
const BREAKER_COOLDOWN_MIN = 15;
const BREAKER_COOLDOWN_MAX = 60;

/* -------------------------------- breaker -------------------------------- */

export class PluginBreaker {
	state: ApiState = "Online";
	private failures = 0;
	private cooldown = BREAKER_COOLDOWN_MIN;
	private cooldownUntil = 0;
	private probing = false;
	private degradedSince = 0;

	private readonly box: PluginBox;
	private readonly http: PluginHttp;
	private readonly onRecovered: () => void;
	private readonly opts: PluginBox["opts"];
	private readonly stats: BoxStats;
	private readonly store: PluginStore;

	constructor(
		box: PluginBox,
		http: PluginHttp,
		store: PluginStore,
		onRecovered: () => void
	) {
		this.box = box;
		this.http = http;
		this.onRecovered = onRecovered;
		this.opts = box.opts;
		this.stats = box.stats;
		this.store = store;
	}

	/** One tick: probe once the cool-down is over. */
	probeIfDue(wall: number) {
		if (
			this.state === "Degraded" &&
			!this.probing &&
			wall >= this.cooldownUntil
		) {
			this.probe();
		}
	}

	setState(next: ApiState) {
		if (next === this.state) {
			return;
		}
		if (this.state === "Degraded") {
			this.stats.degradedMs += realNow() - this.degradedSince;
		}
		if (next === "Degraded") {
			this.degradedSince = realNow();
			this.stats.breakerOpens += 1;
		}
		this.state = next;
	}

	success() {
		this.failures = 0;
		this.cooldown = BREAKER_COOLDOWN_MIN;
		if (this.state !== "Online") {
			this.setState("Online");
			this.onRecovered();
		}
	}

	/** Sync_CooldownDeadline: jitter in the upper half of the cool-down. */
	private cooldownDeadline() {
		const half = Math.floor(this.cooldown / 2);
		return (
			nowS() + half + Math.floor(this.opts.rand() * (this.cooldown - half + 1))
		);
	}

	failure(weight = 1) {
		this.failures += weight;
		if (this.state === "Online" && this.failures >= BREAKER_FAILURES) {
			this.cooldownUntil = this.cooldownDeadline();
			this.setState("Degraded");
		}
	}

	private probe() {
		this.probing = true;
		this.stats.probes += 1;
		this.http
			.request("ping", "GET", `/ping?installId=${this.box.installId}`)
			.then(async (res) => {
				this.probing = false;
				if (res.status === 200) {
					const body = (await res.json().catch(() => null)) as {
						seqFloor?: number;
					} | null;
					this.store.applySeqFloor(body?.seqFloor);
					this.success();
					return;
				}
				await res.text().catch(() => "");
				const ra = Number(res.headers.get("retry-after") ?? "0");
				this.probeFailed(Number.isFinite(ra) && ra > 0 ? ra : 0);
			})
			.catch(() => {
				this.probing = false;
				this.probeFailed();
			});
	}

	private probeFailed(retryAfter = 0) {
		if (this.state === "Degraded") {
			this.cooldown = Math.min(BREAKER_COOLDOWN_MAX, this.cooldown * 2);
		}
		this.cooldownUntil = this.cooldownDeadline();
		if (retryAfter > 0 && nowS() + retryAfter > this.cooldownUntil) {
			this.cooldownUntil =
				nowS() + Math.min(retryAfter, BREAKER_COOLDOWN_MAX * 5);
		}
		this.setState("Degraded");
	}

	/** Close the degraded accounting at the end of the run. */
	finish() {
		if (this.state === "Degraded") {
			this.stats.degradedMs += realNow() - this.degradedSince;
			this.degradedSince = realNow();
		}
	}
}
