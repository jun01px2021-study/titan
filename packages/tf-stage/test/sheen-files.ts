// The sheen's two pictures for tests: three with a loader that needs no
// browser, and the canvas sheen.ts cuts the cube's faces with.

const THREE = await import("three");

/** One face of the stand-in cube, in pixels. */
const FACE = 4;

/** three that loads the sheen's pictures, or none of them, and what was
 * asked for. */
export function withSheen(fail = false) {
	const asked: string[] = [];
	class TextureLoader {
		loadAsync(url: string) {
			asked.push(url);
			const image = { height: FACE, width: FACE * 6 } as HTMLImageElement;
			return fail
				? Promise.reject(new Error("404"))
				: Promise.resolve(new THREE.Texture(image));
		}
	}
	return {
		asked,
		three: { ...THREE, TextureLoader } as unknown as typeof THREE,
	};
}

/** Gives the page a canvas; answers where on the strip each face was cut,
 * and what takes the canvas away again. */
export function withCanvas() {
	const cuts: number[] = [];
	const before = globalThis.document;
	const canvas = () => ({
		getContext: () => ({
			drawImage: (_image: unknown, x: number) => cuts.push(x),
		}),
	});
	globalThis.document = { createElement: canvas } as unknown as Document;
	return {
		cuts,
		restore() {
			globalThis.document = before;
		},
	};
}
