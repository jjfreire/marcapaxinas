import pkg from "../package.json";

// Where this deployment's source code lives, linked from Me and the public
// landing (AGPL-3.0 §13: whoever uses a modified version over a network
// should be offered its source). If you deploy a modified copy, point this
// at your fork.
export const SOURCE_URL = "https://github.com/jjfreire/marcapaxinas";

export const APP_VERSION: string = pkg.version;
