// biome-ignore-all lint/complexity/noExcessiveCognitiveComplexity: mirrors titan-api's lane functions one to one
// biome-ignore-all lint/suspicious/noUnnecessaryConditions: flags flip across awaits and timer callbacks
// The delivery lane of one plugin model: one batch in flight, when to flush,
// the batch size and what each answer of the API does to its rows.
import { realNow } from "./clock";
import type { BoxStats, PluginBox, Row, Terminal } from "./plugin";
import type { PluginBreaker } from "./plugin-breaker";
import { type PluginHttp, REQUEST_TIMEOUT_MS } from "./plugin-http";
import type { PluginPlayers } from "./plugin-players";
import { nowS, type PluginStore } from "./plugin-store";

const FLUSH_READY_ROWS = 25;
const FLUSH_OLDEST_SECONDS = 5;
const MAX_BATCH_EVENTS = 100;
const MAX_BATCH_BYTES = 61_440;
const ROW_OVERHEAD_BYTES = 256;
const BREAKER_TIMEOUT_WEIGHT = 3;
const MAX_BATCH_RECOVER_AFTER = 10;
const BENIGN_RETRY = new Set([
	"BATCH_TIME_BUDGET",
	"BLOCKED_BY_PREVIOUS",
	"BATCH_IN_PROGRESS",
]);

/* --------------------------------- batches ------------------------------- */

export class PluginLane {
	inFlight = false;
	private inFlightSeqs: number[] = [];
	flushRequested = false;
	private urgent = false;
	private maxBatch = MAX_BATCH_EVENTS;
	private batchOkStreak = 0;
	inFlightSince = 0;
	private readonly noticeSeen = new Set<string>();
	private wake: ReturnType<typeof setTimeout> | null = null;

	private readonly box: PluginBox;
	private readonly breaker: PluginBreaker;
	private readonly http: PluginHttp;
	private readonly opts: PluginBox["opts"];
	private readonly players: PluginPlayers;
	private readonly stats: BoxStats;
	private readonly store: PluginStore;

	constructor(
		box: PluginBox,
		store: PluginStore,
		http: PluginHttp,
		breaker: PluginBreaker,
		players: PluginPlayers
	) {
		this.box = box;
		this.breaker = breaker;
		this.http = http;
		this.opts = box.opts;
		this.players = players;
		this.stats = box.stats;
		this.store = store;
	}

	scheduleWake() {
		if (this.wake) {
			return;
		}
		this.wake = setTimeout(
			() => {
				this.wake = null;
				this.tryFlush(false);
			},
			Math.max(5, Math.round(100 / this.opts.speed))
		);
	}

	cancelWake() {
		if (this.wake) {
			clearTimeout(this.wake);
		}
	}

	tryFlush(force: boolean) {
		if (this.inFlight || this.breaker.state !== "Online" || this.box.stopped) {
			return;
		}
		const ready = this.store.readyRows();
		if (ready.length === 0) {
			this.flushRequested = false;
			this.urgent = false;
			return;
		}
		const now = nowS();
		const oldest = Math.min(...ready.map((r) => r.occurredAt));
		const immediate = ready.some((r) => r.immediate && r.attempts === 0);
		if (
			force ||
			this.urgent ||
			this.flushRequested ||
			immediate ||
			ready.length >= FLUSH_READY_ROWS ||
			now - oldest >= FLUSH_OLDEST_SECONDS
		) {
			this.flushRequested = false;
			this.urgent = false;
			this.sendBatch(ready).catch((err: unknown) =>
				console.error(`[${this.box.name}] send`, err)
			);
		}
	}

	private async sendBatch(ready: Row[]) {
		const rows: Row[] = [];
		let bytes = 0;
		let cut = false;
		for (const r of ready) {
			if (rows.length >= this.maxBatch) {
				cut = true;
				break;
			}
			const size = r.payloadLen + ROW_OVERHEAD_BYTES;
			if (rows.length > 0 && bytes + size > MAX_BATCH_BYTES) {
				cut = true;
				break;
			}
			rows.push(r);
			bytes += size;
		}
		if (rows.length === 0) {
			return;
		}
		for (const r of rows) {
			r.attempts += 1;
		}
		this.inFlight = true;
		this.inFlightSince = realNow();
		this.inFlightSeqs = rows.map((r) => r.seq);
		this.stats.batches += 1;
		this.stats.batchEvents += rows.length;
		this.stats.batchSizes.push(rows.length);
		const body = {
			events: rows.map((r) => ({
				id: this.box.eventId(r.seq),
				occurredAt: r.occurredAt,
				payload: r.payload,
				prevSeq: r.prevSeq,
				seq: r.seq,
				sessionId: r.sessionId,
				steamId: r.steamId,
				type: r.type,
				v: 1,
			})),
			server: {
				bootId: this.box.bootId,
				installId: this.box.installId,
				map: this.box.map,
				pluginVersion: "3.1.0.1",
			},
		};
		const full = cut || rows.length >= this.maxBatch;
		let res: Response;
		try {
			res = await this.http.request("batch", "POST", "/events:batch", body);
		} catch {
			const timedOut =
				realNow() - this.inFlightSince >= REQUEST_TIMEOUT_MS - 1000;
			this.inFlight = false;
			this.stats.netErrors += 1;
			this.backoffBatch(0);
			this.breaker.failure(timedOut ? BREAKER_TIMEOUT_WEIGHT : 1);
			return;
		}
		this.inFlight = false;
		const { status } = res;
		this.stats.httpStatus[status] = (this.stats.httpStatus[status] ?? 0) + 1;
		if (status === 200) {
			let data: Record<string, unknown> | null = null;
			try {
				data = (await res.json()) as Record<string, unknown>;
			} catch {
				data = null;
			}
			if (!data) {
				this.backoffBatch(0);
				this.breaker.failure();
				return;
			}
			this.breaker.success();
			if (this.maxBatch < MAX_BATCH_EVENTS) {
				this.batchOkStreak += 1;
				if (this.batchOkStreak >= MAX_BATCH_RECOVER_AFTER) {
					this.batchOkStreak = 0;
					this.maxBatch = Math.min(MAX_BATCH_EVENTS, this.maxBatch * 2);
				}
			}
			this.handleBatch(data, full);
			return;
		}
		await res.text().catch(() => "");
		if (status === 401 || status === 409) {
			this.backoffBatch(0);
			this.breaker.setState("Misconfigured");
			return;
		}
		if (status === 413) {
			this.maxBatch = Math.max(1, Math.floor(this.maxBatch / 2));
			this.batchOkStreak = 0;
			this.backoffBatch(0);
			return;
		}
		const ra = Number(res.headers.get("retry-after") ?? "0");
		this.backoffBatch(Number.isFinite(ra) && ra > 0 ? ra : 0);
		this.breaker.failure();
	}

	private backoffBatch(retryAfter: number) {
		const done = new Set<string>();
		for (const seq of this.inFlightSeqs) {
			const row = this.store.outbox.get(seq);
			if (row && !done.has(row.chain)) {
				done.add(row.chain);
				this.store.backoffChain(row.chain, retryAfter);
			}
		}
		this.inFlightSeqs = [];
	}

	private handleBatch(data: Record<string, unknown>, full: boolean) {
		const results = (data.results ?? []) as {
			code?: string;
			id: string;
			original?: string;
			result?: unknown;
			retryAfterMs?: number;
			status: string;
		}[];
		const backedOff = new Set<string>();
		for (const r of results) {
			const seq = Number(r.id.split(":").at(-1));
			const row = this.store.outbox.get(seq);
			this.stats.statuses[r.status] = (this.stats.statuses[r.status] ?? 0) + 1;
			if (r.status === "retry") {
				const code = r.code ?? "?";
				this.stats.retries[code] = (this.stats.retries[code] ?? 0) + 1;
			}
			if (!row) {
				continue;
			}
			let { status } = r;
			if (status === "duplicate") {
				this.stats.duplicates += 1;
				if (r.original === "rejected" || r.original === "expired") {
					status = r.original;
				}
			}
			if (status === "retry") {
				const retryAfter = Math.ceil((r.retryAfterMs ?? 0) / 1000);
				if (BENIGN_RETRY.has(r.code ?? "")) {
					// Sync_DeferChain: wait, never escalate the chain's backoff.
					const c = this.store.chains.get(row.chain) ?? {
						attempts: 0,
						nextTryAt: 0,
					};
					c.nextTryAt = Math.max(c.nextTryAt, nowS() + retryAfter);
					this.store.chains.set(row.chain, c);
				} else if (!backedOff.has(row.chain)) {
					backedOff.add(row.chain);
					this.store.backoffChain(row.chain, retryAfter);
				}
				continue;
			}
			this.store.outbox.delete(seq);
			if (status === "applied" || status === "duplicate") {
				const c = this.store.chains.get(row.chain);
				if (c && c.attempts > 0) {
					c.attempts = 0;
					c.nextTryAt = 0;
				}
			}
			if (!this.store.terminal.has(seq)) {
				const t: Terminal = { code: r.code, result: r.result, status };
				if (status === "duplicate") {
					t.status = r.original ?? "applied";
				}
				this.store.terminal.set(seq, t);
				this.opts.hooks?.onResult?.(this.box, row, t);
			}
		}
		this.inFlightSeqs = [];
		this.store.applySeqFloor(data.seqFloor);
		const notices = (data.notices ?? []) as {
			data: unknown;
			eventId?: string;
			kind: string;
			steamId: string;
		}[];
		for (const n of notices) {
			// Sync_FirstNotice: a duplicate's replayed notice is shown once.
			if (n.eventId) {
				const key = `${n.eventId}|${n.kind}|${n.steamId}`;
				if (this.noticeSeen.has(key)) {
					this.stats.noticeReplays += 1;
					continue;
				}
				this.noticeSeen.add(key);
			}
			this.stats.noticesSeen += 1;
			this.opts.hooks?.onNotice?.(this.box, n.steamId, n.kind, n.data);
		}
		const revs = (data.revs ?? {}) as Record<string, Record<string, string>>;
		for (const [steamId, sections] of Object.entries(revs)) {
			this.players.applyRevs(steamId, sections);
		}
		// Sync_HandleBatch: only a batch cut by the size limits leaves rows known
		// to wait ("legacy": the old rule, after every 200).
		if (this.opts.lane === "legacy" || full) {
			this.flushRequested = true;
		}
	}
}
