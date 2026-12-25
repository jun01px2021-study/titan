// Runs one line of JavaScript in the launcher's page and prints what it
// returns, for launcher-use.ps1: the launcher's own commands (install a pack,
// compare it) without clicks. The page answers on WebView2's debugging port,
// which only the measuring run opens.
//
//   node scripts/release/launcher-page.mjs <port> <expression> [seconds to wait for the page]
const [port, expression, wait = "0"] = process.argv.slice(2);
const end = Date.now() + Number(wait) * 1000;

async function findPage() {
	const pages = await (
		await fetch(`http://127.0.0.1:${port}/json/list`)
	).json();
	const found = pages.find(
		({ type, url }) => type === "page" && url.includes("tauri.localhost")
	);
	if (!found) {
		throw new Error(`no launcher page among ${pages.map(({ url }) => url)}`);
	}
	return found;
}

let page;
while (!page) {
	try {
		page = await findPage();
	} catch (problem) {
		if (Date.now() >= end) {
			throw problem;
		}
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
}

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
	socket.onopen = resolve;
	socket.onerror = reject;
});
const answer = new Promise((resolve, reject) => {
	socket.onmessage = ({ data }) => {
		const message = JSON.parse(data);
		if (message.id === 1) {
			resolve(message);
		}
	};
	socket.onclose = () => reject(new Error("the page went away"));
});
socket.send(
	JSON.stringify({
		id: 1,
		method: "Runtime.evaluate",
		params: { awaitPromise: true, expression, returnByValue: true },
	})
);
const { error, result } = await answer;
if (error || result.exceptionDetails) {
	const thrown = result?.exceptionDetails?.exception;
	throw new Error(
		JSON.stringify(error ?? thrown?.value ?? thrown?.description)
	);
}
console.log(JSON.stringify(result.result.value ?? null));
process.exit(0);
