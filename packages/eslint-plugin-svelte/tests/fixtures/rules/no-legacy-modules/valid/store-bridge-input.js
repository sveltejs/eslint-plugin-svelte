import { fromStore, toStore } from 'svelte/store';

export { fromStore as from } from 'svelte/store';
export { toStore };
export const convert = fromStore;
