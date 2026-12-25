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

async function waitForPage() {
	for (;;) {
		try {
			return await findPage();
		} catch (problem) {
			if (Date.now() >= end) {
				throw problem;
			}
			await new Promise((resolve) => setTimeout(resolve, 20));
		}
	}
}

async function evaluate() {
	const page = await waitForPage();
	const socket = new WebSocket(page.webSocketDebuggerUrl);
	try {
		return await new Promise((resolve, reject) => {
			socket.onopen = () =>
				socket.send(
					JSON.stringify({
						id: 1,
						method: "Runtime.evaluate",
						params: { awaitPromise: true, expression, returnByValue: true },
					})
				);
			socket.onmessage = ({ data }) => {
				const message = JSON.parse(data);
				if (message.id === 1) {
					resolve(message);
				}
			};
			socket.onerror = () => reject(new Error("no link to the page"));
			socket.onclose = () => reject(new Error("the page went away"));
		});
	} finally {
		socket.close();
	}
}

// A start can load the page a second time, which drops the first question.
// Only a caller that waits for the page asks again: a command must run once.
async function ask() {
	for (;;) {
		let problem;
		try {
			const message = await evaluate();
			if (message.error?.code !== -32_000) {
				return message;
			}
			problem = new Error(JSON.stringify(message.error));
		} catch (thrown) {
			problem = thrown;
		}
		if (Date.now() >= end) {
			throw problem;
		}
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
}

const { error, result } = await ask();
if (error || result.exceptionDetails) {
	const thrown = result?.exceptionDetails?.exception;
	throw new Error(
		JSON.stringify(error ?? thrown?.value ?? thrown?.description)
	);
}
console.log(JSON.stringify(result.result.value ?? null));
process.exit(0);
