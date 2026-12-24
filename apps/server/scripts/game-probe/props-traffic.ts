// Properties of good events beside bad ones: they still get their answer.
import { GameEventModel } from "@hype/db";

import { type Prop, probe, rec } from "./context";
import { freshSteamId, http, Install } from "./lib";
import { BASE } from "./options";
import {
	batch,
	DEV_STEAM_IDS,
	heartbeat,
	makeServer,
	startSessions,
} from "./servers";

/** A community server whose 11th new player in an hour arrives. */
export const newusers: Prop = async () => {
	const s = await makeServer("community");
	const inst = new Install();
	const ids = Array.from({ length: 12 }, () => freshSteamId());
	await heartbeat("newusers", s, 30);
	const starts = ids.map((id, i) =>
		inst.emit("session.start", id, {
			map: "pl_probe",
			name: `New ${i}`,
			team: 2,
		})
	);
	const r = await batch("newusers", s, inst.batch(starts));
	const after = await http(probe, "newusers", "GET", `${BASE}/ping`, {
		ip: s.ip,
		token: s.token,
	});
	const codes = (r.body?.results ?? []).map(
		(x) => `${x.status}:${x.code ?? ""}`
	);
	rec.check(
		"newusers",
		"legitimate new-player traffic does not take the server offline",
		after.status === 200,
		{
			afterPing: after.status,
			afterText: after.text.slice(0, 120),
			codes,
		}
	);
};

/** A poison event makes the WHOLE batch 500: the valid events beside it are never answered. */
export const headofline: Prop = async () => {
	const s = await makeServer("dev");
	const inst = new Install();
	const p = DEV_STEAM_IDS[70] as string;
	await startSessions("headofline", s, inst, [p]);
	const good = inst.emit("debug.echo", p, { data: "good", n: 1 });
	good.prevSeq = null;
	const poison = inst.emit("no.such.type", p, { "\u0000": 1 });
	poison.prevSeq = null;
	const res = [] as number[];
	for (let i = 0; i < 3; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: plugin-style resend
		res.push((await batch("headofline", s, inst.batch([good, poison]))).status);
	}
	const stored = await GameEventModel.countDocuments({ eventId: good.id });
	rec.check(
		"headofline",
		"a valid event batched with a poison event is still answered",
		res.every((x) => x === 200),
		{
			goodStored: stored,
			statuses: res,
		}
	);
};
