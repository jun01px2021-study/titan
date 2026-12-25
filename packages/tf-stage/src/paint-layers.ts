// Lays the picture of a painted weapon together, the way TF2's texture
// compositor does: every step of the paint is drawn into a texture of its own
// and the next one reads it. It has a WebGL of its own, gone again when the
// picture is done, so the stage's renderer never has to know.

import type { Layer, Levels, Move } from "./paint-plan";

/** Side of the picture, in pixels. */
const SIZE = 1024;
/** How many groups of a weapon one layer can pick, as in TF2. */
const MAX_GROUPS = 16;

const VERTEX = `#version 300 es
uniform float flip;
out vec2 at;
void main() {
	at = vec2( gl_VertexID & 1, gl_VertexID >> 1 );
	gl_Position = vec4( ( at * 2.0 - 1.0 ) * vec2( 1.0, flip ), 0.0, 1.0 );
}`;

/** What one pass draws: a layer as it is, a layer where the mask is white, a
 * sticker by its own alpha, white on some groups, or the finished picture. */
const MODES = { groups: 0, last: 1, masked: 2, plain: 3, sticker: 4 } as const;
type Mode = keyof typeof MODES;

/** Levels work on the sRGB numbers, as in an image editor, and the rest on
 * light. */
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D picture;
uniform sampler2D mask;
uniform vec3 pictureLevels;
uniform vec3 maskLevels;
uniform mat3 pictureMove;
uniform mat3 maskMove;
uniform int mode;
uniform float groups[ ${MAX_GROUPS} ];
in vec2 at;
out vec4 colour;

vec3 toNumbers( vec3 light ) {
	return mix( light * 12.92, 1.055 * pow( light, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, light ) );
}
vec3 toLight( vec3 numbers ) {
	return mix( numbers / 12.92, pow( ( numbers + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, numbers ) );
}
vec3 levelled( vec3 light, vec3 levels ) {
	if ( levels == vec3( 0.0, 1.0, 1.0 ) ) return light;
	vec3 numbers = toNumbers( light ) - levels.x;
	float range = levels.y - levels.x;
	vec3 part = range == 0.0 ? step( 0.0, numbers ) : clamp( numbers / range, 0.0, 1.0 );
	return toLight( pow( part, vec3( levels.z ) ) );
}

void main() {
	vec2 uv = ( pictureMove * vec3( at, 1.0 ) ).xy;
	vec4 found = texture( picture, uv );
	if ( mode == ${MODES.groups} ) {
		float group = floor( found.r * 255.0 / 16.0 + 0.5 );
		colour = vec4( 0.0, 0.0, 0.0, 1.0 );
		for ( int i = 0; i < ${MAX_GROUPS}; i ++ ) {
			if ( groups[ i ] > 0.0 && groups[ i ] == group ) colour = vec4( 1.0 );
		}
		return;
	}
	vec3 light = levelled( found.rgb, pictureLevels );
	float alpha = 1.0;
	if ( mode == ${MODES.masked} ) {
		vec2 maskUv = ( maskMove * vec3( at, 1.0 ) ).xy;
		alpha = levelled( texture( mask, maskUv ).rgb, maskLevels ).r;
	}
	if ( mode == ${MODES.sticker} ) {
		if ( uv != clamp( uv, 0.0, 1.0 ) ) discard;
		alpha = found.a;
	}
	colour = vec4( mode == ${MODES.last} ? toNumbers( light ) : light, alpha );
}`;

const AS_IS: Levels = [0, 1, 1];
const IN_PLACE: Move = [1, 0, 0, 0, 1, 0];

/** A texture and how the next pass reads it. */
interface Source {
	levels: Levels;
	move: Move;
	/** The texture is a step's own, free for another one once it is read. */
	own: boolean;
	texture: WebGLTexture;
}

type Blend = "add" | "lerp" | "mul" | "none";

type Gl = WebGL2RenderingContext;

function compile(gl: Gl): WebGLProgram {
	const program = gl.createProgram();
	for (const [type, text] of [
		[gl.VERTEX_SHADER, VERTEX],
		[gl.FRAGMENT_SHADER, FRAGMENT],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) {
			throw new Error("No shader");
		}
		gl.shaderSource(shader, text);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		throw new Error(`Paint shader: ${gl.getProgramInfoLog(program)}`);
	}
	return program;
}

/** Draws the passes of one picture. */
class Compositor {
	private readonly free: WebGLTexture[] = [];
	private readonly gl: Gl;
	private readonly pictures: ReadonlyMap<string, ImageBitmap>;
	private readonly program: WebGLProgram;
	private readonly uploads = new Map<string, WebGLTexture>();

	constructor(gl: Gl, pictures: ReadonlyMap<string, ImageBitmap>) {
		this.gl = gl;
		this.pictures = pictures;
		this.program = compile(gl);
		// biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram is no React hook
		gl.useProgram(this.program);
		gl.uniform1i(this.at("mask"), 1);
		gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
		gl.viewport(0, 0, SIZE, SIZE);
		gl.disable(gl.DEPTH_TEST);
	}

	private at(name: string): WebGLUniformLocation | null {
		return this.gl.getUniformLocation(this.program, name);
	}

	/** A picture of the game; white for a step that names none. */
	private upload(path: string, numbers: boolean): WebGLTexture {
		const key = `${numbers} ${path}`;
		const known = this.uploads.get(key);
		if (known) {
			return known;
		}
		const { gl } = this;
		const texture = gl.createTexture();
		const image = this.pictures.get(path);
		// Group numbers are read as they are stored.
		const format = numbers ? gl.RGBA8 : gl.SRGB8_ALPHA8;
		gl.bindTexture(gl.TEXTURE_2D, texture);
		if (image) {
			gl.texImage2D(gl.TEXTURE_2D, 0, format, gl.RGBA, gl.UNSIGNED_BYTE, image);
		} else {
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				format,
				1,
				1,
				0,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				new Uint8Array([255, 255, 255, 255])
			);
		}
		if (numbers) {
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
		} else {
			gl.generateMipmap(gl.TEXTURE_2D);
		}
		this.uploads.set(key, texture);
		return texture;
	}

	private target(): WebGLTexture {
		const old = this.free.pop();
		if (old) {
			return old;
		}
		const { gl } = this;
		const texture = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, SIZE, SIZE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		return texture;
	}

	private read(unit: 0 | 1, name: "mask" | "picture", from: Source) {
		const { gl } = this;
		const [a, b, c, d, e, f] = from.move;
		gl.activeTexture(gl.TEXTURE0 + unit);
		gl.bindTexture(gl.TEXTURE_2D, from.texture);
		gl.uniform3f(this.at(`${name}Levels`), ...from.levels);
		gl.uniformMatrix3fv(this.at(`${name}Move`), false, [
			a,
			d,
			0,
			b,
			e,
			0,
			c,
			f,
			1,
		]);
	}

	private blend(how: Blend) {
		const { gl } = this;
		if (how === "none") {
			gl.disable(gl.BLEND);
			return;
		}
		gl.enable(gl.BLEND);
		if (how === "mul") {
			gl.blendFunc(gl.DST_COLOR, gl.ZERO);
		} else if (how === "add") {
			gl.blendFunc(gl.ONE, gl.ONE);
		} else {
			gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
		}
	}

	/** One pass over `into`, or onto the canvas. */
	private draw(
		into: WebGLTexture | null,
		mode: Mode,
		how: Blend,
		from: Source,
		mask?: Source
	) {
		const { gl } = this;
		this.read(0, "picture", from);
		if (mask) {
			this.read(1, "mask", mask);
		} else {
			// The last mask may be what this pass draws into.
			gl.activeTexture(gl.TEXTURE1);
			gl.bindTexture(gl.TEXTURE_2D, null);
		}
		if (into) {
			gl.framebufferTexture2D(
				gl.FRAMEBUFFER,
				gl.COLOR_ATTACHMENT0,
				gl.TEXTURE_2D,
				into,
				0
			);
		} else {
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		}
		// A picture's first row is at the top, a canvas's at the bottom.
		gl.uniform1f(this.at("flip"), into ? 1 : -1);
		gl.uniform1i(this.at("mode"), MODES[mode]);
		this.blend(how);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		for (const { own, texture } of [from, ...(mask ? [mask] : [])]) {
			if (own) {
				this.free.push(texture);
			}
		}
	}

	private lay(layer: Layer): Source {
		if (layer.kind === "picture") {
			const { levels, move, path } = layer;
			return { levels, move, own: false, texture: this.upload(path, false) };
		}
		const drawn = this.step(layer);
		return { levels: AS_IS, move: IN_PLACE, own: true, texture: drawn };
	}

	private step(layer: Exclude<Layer, { kind: "picture" }>): WebGLTexture {
		if (layer.kind === "groups") {
			const into = this.target();
			const groups = new Float32Array(MAX_GROUPS);
			groups.set(layer.pick.slice(0, MAX_GROUPS));
			this.gl.uniform1fv(this.at("groups"), groups);
			this.draw(into, "groups", "none", {
				levels: AS_IS,
				move: IN_PLACE,
				own: false,
				texture: this.upload(layer.path, true),
			});
			return into;
		}
		if (layer.kind === "sticker") {
			const { levels, move, on, path } = layer;
			const under = this.lay(on);
			const into = this.target();
			const texture = this.upload(path, false);
			this.draw(into, "plain", "none", under);
			this.draw(into, "sticker", "lerp", { levels, move, own: false, texture });
			return into;
		}
		const sources = layer.parts.map((part) => this.lay(part));
		const into = this.target();
		const [first, second, mask] = sources;
		if (layer.kind === "lerp" && first && second && mask) {
			this.draw(into, "plain", "none", first);
			this.draw(into, "masked", "lerp", second, mask);
			return into;
		}
		for (const [index, source] of sources.entries()) {
			this.draw(
				into,
				"plain",
				index === 0 || layer.kind === "lerp" ? "none" : layer.kind,
				source
			);
		}
		return into;
	}

	finish(layer: Layer) {
		this.draw(null, "last", "none", this.lay(layer));
	}
}

function canvasOf(side: number): HTMLCanvasElement {
	const canvas = document.createElement("canvas");
	canvas.width = side;
	canvas.height = side;
	return canvas;
}

/** The finished picture; it throws where the browser has no WebGL 2. */
export function layPaint(
	layer: Layer,
	pictures: ReadonlyMap<string, ImageBitmap>
): HTMLCanvasElement {
	const work = canvasOf(SIZE);
	const gl = work.getContext("webgl2", {
		alpha: false,
		antialias: false,
		depth: false,
	});
	const done = canvasOf(SIZE);
	const paper = done.getContext("2d");
	if (!(gl && paper)) {
		throw new Error("No WebGL 2 for a weapon's paint");
	}
	try {
		new Compositor(gl, pictures).finish(layer);
		paper.drawImage(work, 0, 0);
	} finally {
		// A page may only have a few of these at a time.
		gl.getExtension("WEBGL_lose_context")?.loseContext();
	}
	return done;
}
