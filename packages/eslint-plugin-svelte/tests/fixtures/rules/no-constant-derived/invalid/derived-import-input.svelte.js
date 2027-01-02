import { derived } from './store.js';

export function create() {
	let count = $derived(0);
	return () => derived(count);
}
