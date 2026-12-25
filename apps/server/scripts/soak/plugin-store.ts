// biome-ignore-all lint/complexity/noExcessiveCognitiveComplexity: mirrors titan-api's lane functions one to one
// The local store of one plugin model: outbox rows with their per-player
// chains, the sequence, the chains' backoff and the terminal results.
import type { BoxStats, PluginBox, Row, Terminal } from "./plugin";

const BACKOFF_CAP_SECONDS = 60;
const IMMEDIATE_DEADLINE_SECONDS = 60;
const SEQ_FLOOR_MARGIN = 1000;

interface Chain {
	attempts: number;
	nextTryAt: number;
}

export const nowS = () => Math.floor(Date.now() / 1000);

export class PluginStore {
	readonly chains = new Map<string, Chain>();
	readonly lastSeq = new Map<string, number>();
	readonly terminal = new Map<number, Terminal>();
	outbox = new Map<number, Row>();
	nextSeq = 1;

	private readonly box: PluginBox;
	private readonly opts: PluginBox["opts"];
	private readonly stats: BoxStats;

	constructor(box: PluginBox) {
		this.box = box;
		this.opts = box.opts;
		this.stats = box.stats;
	}

	/** Outbox_Insert: takes the next seq and links the row to its chain. */
	insert(
		type: string,
		steamId: string | null,
		payload: Record<string, unknown>,
		opts: { immediate?: boolean; occurredAt?: number }
	): Row {
		const seq = this.nextSeq;
		this.nextSeq += 1;
		const chain = steamId ?? `#${type}`;
		const occurredAt = opts.occurredAt ?? nowS();
		const row: Row = {
			attempts: 0,
			chain,
			deadlineAt: opts.immediate ? occurredAt + IMMEDIATE_DEADLINE_SECONDS : 0,
			immediate: Boolean(opts.immediate),
			occurredAt,
			payload,
			payloadLen: JSON.stringify(payload).length,
			prevSeq: this.lastSeq.get(chain) ?? null,
			seq,
			sessionId: steamId
				? (this.box.players.get(steamId)?.sessionId ?? null)
				: null,
			steamId,
			type,
		};
		this.lastSeq.set(chain, seq);
		this.outbox.set(seq, row);
		if (this.outbox.size > this.stats.maxDepth) {
			this.stats.maxDepth = this.outbox.size;
			this.stats.maxDepthAt = Date.now();
		}
		return row;
	}

	expireUnsent() {
		const now = nowS();
		for (const row of [...this.outbox.values()]) {
			if (row.attempts === 0 && row.deadlineAt > 0 && row.deadlineAt < now) {
				// Outbox_DropUnsent: relink the chain, dead_letter, TitanEvent_Expired.
				for (const r of this.outbox.values()) {
					if (r.chain === row.chain && r.prevSeq === row.seq) {
						r.prevSeq = row.prevSeq;
					}
				}
				if (this.lastSeq.get(row.chain) === row.seq) {
					this.lastSeq.set(row.chain, row.prevSeq ?? 0);
				}
				this.outbox.delete(row.seq);
				this.stats.expiredLocally += 1;
				const t = { code: "DEADLINE_LOCAL", status: "expired" };
				this.terminal.set(row.seq, t);
				this.opts.hooks?.onResult?.(this.box, row, t);
			}
		}
	}

	/** Store_RaiseSeqFloor: only a floor strictly above the last used seq is a rewind. */
	applySeqFloor(floor: unknown) {
		if (typeof floor !== "number") {
			return;
		}
		const current = this.nextSeq - 1;
		if (floor <= current) {
			return;
		}
		this.stats.seqRaises += 1;
		this.nextSeq = floor + SEQ_FLOOR_MARGIN + 1;
	}

	private isReady(row: Row, now: number, immChains: Set<string>) {
		const c = this.chains.get(row.chain);
		return !c || c.nextTryAt <= now || immChains.has(row.chain);
	}

	readyRows(): Row[] {
		const now = nowS();
		const immChains = new Set<string>();
		for (const r of this.outbox.values()) {
			if (r.immediate && r.attempts === 0) {
				immChains.add(r.chain);
			}
		}
		const ready: Row[] = [];
		for (const r of this.outbox.values()) {
			if (this.isReady(r, now, immChains)) {
				ready.push(r);
			}
		}
		ready.sort((a, z) => {
			const ai = immChains.has(a.chain) ? 1 : 0;
			const zi = immChains.has(z.chain) ? 1 : 0;
			return zi - ai || a.seq - z.seq;
		});
		return ready;
	}

	backoffChain(chain: string, retryAfter: number) {
		const c = this.chains.get(chain) ?? { attempts: 0, nextTryAt: 0 };
		let ceiling = 1;
		for (let i = 0; i < c.attempts && ceiling < BACKOFF_CAP_SECONDS; i += 1) {
			ceiling *= 2;
		}
		ceiling = Math.min(ceiling, BACKOFF_CAP_SECONDS);
		let delay = Math.floor(this.opts.rand() * (ceiling + 1));
		if (retryAfter > delay) {
			delay = retryAfter;
		}
		c.attempts += 1;
		c.nextTryAt = nowS() + delay;
		this.chains.set(chain, c);
	}
}
