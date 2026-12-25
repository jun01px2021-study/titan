import { TextureLoader } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/**
 * The model loader of the worn look viewer. Textures inside the model files
 * load as <img> (img-src allows blob:), not through fetch (connect-src is
 * 'self' only).
 */
export function figureLoader(): GLTFLoader {
	const loader = new GLTFLoader();
	loader.register((parser) => {
		parser.textureLoader = new TextureLoader(parser.options.manager);
		return { name: "TITAN_img_textures" };
	});
	return loader;
}
