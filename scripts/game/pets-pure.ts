// Runs pets_tf2/space-pure.sp, which has only numbers in it, as JavaScript: for pets-space.test.ts and
// pets-pace.test.ts. Only its declarations are written another way.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const COMMENT = /\/\*[\s\S]*?\*\/|\/\/.*$/gm;
const DEFINE = /^#define (\w+)\s+(\S+)\s*$/gm;
const HEAD = /^stock \w+ (\w+)\((.*)\)$/gm;
const PARAM_TYPE = /(?:const )?(?:float|int|bool) (\w+)(?:\[\d\])?/g;
const ARRAY = /\bfloat (\w+)\[(\d)\];/g;
const LOCAL = /\b(?:float|int|bool) (?=\w+ =)/g;
const MATH = `const SquareRoot = Math.sqrt, FloatAbs = Math.abs, Cosine = Math.cos,
	Sine = Math.sin, ArcTangent2 = Math.atan2;`;

const PURE = join(
	import.meta.dir,
	"../../game/server/plugins/pets_tf2/space-pure.sp"
);

/** Its functions, and its numbers (`#define`) as they are named there. */
export function loadSpace<T>(): T {
	const names: string[] = [];
	const code = readFileSync(PURE, "utf8")
		.replaceAll("\r\n", "\n")
		.replace(COMMENT, "")
		.replace(DEFINE, (_, name: string, value: string) => {
			names.push(name);
			return `const ${name} = ${value};`;
		})
		.replace(HEAD, (_, name: string, params: string) => {
			names.push(name);
			return `function ${name}(${params.replace(PARAM_TYPE, "$1")})`;
		})
		.replace(ARRAY, "const $1 = new Array($2).fill(0);")
		.replace(LOCAL, "let ");
	return new Function(`${MATH}\n${code}\nreturn { ${names.join(", ")} };`)();
}
