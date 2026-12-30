<script lang="ts">
	import { writable, type Readable, type Writable } from 'svelte/store';

	function mutatingWritable<T>(initial: T) {
		const { subscribe, set, update } = writable(initial);
		return {
			subscribe,
			set,
			update(mutate: (value: T) => void) {
				update((value) => {
					mutate(value);
					return value;
				});
			}
		};
	}

	const items = mutatingWritable<string[]>([]);
	items.update((list) => {
		list.push('a');
	});

	type DraftStore<T> = Readable<T> & {
		update(recipe: (draft: T) => T | void): void;
	};
	export let state: DraftStore<{ count: number }>;
	state.update((draft) => {
		draft.count += 1;
	});

	export let signal: Writable<void>;
	signal.update(() => {});

	const { update: notify } = writable<void>(undefined);
	notify(() => {});
</script>
