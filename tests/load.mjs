// Loads Column Inches (the game folder in game/) on the vendored OpenColumns engine, for the tests
// and tools.
import { loadGameDir } from '../vendor/opencolumns/src/node.js';
import { createEngine } from '../vendor/opencolumns/src/index.js';

export const GAME = new URL('../game/', import.meta.url).pathname;
export const game = await loadGameDir(GAME);
/** A fresh engine (its own event listeners) for the classic game, or with parameters changed. */
export const engine = async (params) => (params ? createEngine(await loadGameDir(GAME, { params })) : createEngine(game));
