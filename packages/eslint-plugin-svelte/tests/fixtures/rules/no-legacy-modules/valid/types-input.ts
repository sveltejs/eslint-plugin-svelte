import type { Writable } from 'svelte/store';
import { type Readable } from 'svelte/store';

export type { Unsubscriber } from 'svelte/store';
export { type Updater } from 'svelte/store';
export type Store = Writable<string> | Readable<string>;
