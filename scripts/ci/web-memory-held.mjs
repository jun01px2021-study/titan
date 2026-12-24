// Which code still holds parts of pages the player left (web-memory.mjs,
// #1819). Reads a heap snapshot: every element outside the page that is still
// in memory, by the shortest way from the browser's roots to it.

const DETACHED = 2;
const STEPS = 14;
/** Edges that do not keep anything alive by themselves. */
const WEAK_PAIR = "pair in WeakMap";

/** Takes the snapshot of one tab, as one parsed object. */
export async function takeSnapshot(cdp) {
	const chunks = [];
	const collect = ({ chunk }) => chunks.push(chunk);
	cdp.on("HeapProfiler.addHeapSnapshotChunk", collect);
	await cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
	cdp.off("HeapProfiler.addHeapSnapshotChunk", collect);
	return JSON.parse(chunks.join(""));
}

function graphOf({ edges, nodes, snapshot, strings }) {
	const { meta } = snapshot;
	const width = meta.node_fields.length;
	const step = meta.edge_fields.length;
	const field = Object.fromEntries(
		meta.node_fields.map((name, at) => [name, at])
	);
	const [edgeTypes] = meta.edge_types;
	const count = nodes.length / width;
	const firstEdge = new Uint32Array(count + 1);
	for (let node = 0; node < count; node += 1) {
		firstEdge[node + 1] =
			firstEdge[node] + nodes[node * width + field.edge_count] * step;
	}
	return {
		count,
		detached: (node) => nodes[node * width + field.detachedness] === DETACHED,
		edgeName: (edge) => {
			const type = edgeTypes[edges[edge]];
			const name = edges[edge + 1];
			return type === "element" || type === "hidden"
				? `[${name}]`
				: strings[name];
		},
		firstEdge,
		nameOf: (node) => strings[nodes[node * width + field.name]].slice(0, 60),
		step,
		targetOf: (edge) => edges[edge + 2] / width,
		weak: (edge) => edgeTypes[edges[edge]] === "weak",
	};
}

/** The edge each object is first reached by, breadth first from the roots. */
function reach(graph) {
	const { count, edgeName, firstEdge, step, targetOf, weak } = graph;
	const from = new Int32Array(count).fill(-1);
	const via = new Int32Array(count).fill(-1);
	const queue = new Uint32Array(count);
	from[0] = 0;
	let end = 1;
	for (let at = 0; at < end; at += 1) {
		const node = queue[at];
		for (let edge = firstEdge[node]; edge < firstEdge[node + 1]; edge += step) {
			const to = targetOf(edge);
			if (from[to] === -1 && !weak(edge) && !isPair(edgeName(edge))) {
				from[to] = node;
				via[to] = edge;
				queue[end] = to;
				end += 1;
			}
		}
	}
	return { from, via };
}

const isPair = (name) => name.endsWith(WEAK_PAIR);

/** The way to `node`, from the roots; the same step over and over once. */
function wayTo(node, graph, { from, via }) {
	const steps = [];
	for (let at = node; at !== 0; at = from[at]) {
		const one = `${graph.nameOf(from[at])}.${graph.edgeName(via[at])}`;
		if (steps.at(-1) !== one) {
			steps.push(one);
		}
	}
	steps.reverse();
	return steps.length > STEPS
		? [...steps.slice(0, 4), "...", ...steps.slice(4 - STEPS)]
		: steps;
}

/** What holds the elements of pages that are gone, most elements first. */
export function heldElements(snapshot, most = 12) {
	const graph = graphOf(snapshot);
	const reached = reach(graph);
	const groups = new Map();
	const holderOf = new Map();
	let total = 0;
	for (let node = 1; node < graph.count; node += 1) {
		if (graph.detached(node) && reached.from[node] !== -1) {
			total += 1;
			// The first part of the page on the way: the rest hangs on it.
			let first = node;
			for (let at = node; at !== 0; at = reached.from[at]) {
				if (graph.detached(at)) {
					first = at;
				}
			}
			holderOf.set(first, (holderOf.get(first) ?? 0) + 1);
		}
	}
	for (const [first, size] of holderOf) {
		const way = wayTo(first, graph, reached).join(" > ");
		const group = groups.get(way) ?? { names: new Set(), size: 0 };
		group.size += size;
		group.names.add(graph.nameOf(first));
		groups.set(way, group);
	}
	return {
		groups: [...groups]
			.sort(([, a], [, b]) => b.size - a.size)
			.slice(0, most)
			.map(([way, { names, size }]) => ({
				names: [...names].slice(0, 3),
				size,
				way,
			})),
		total,
	};
}
