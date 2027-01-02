<script lang="ts">
	import { writable, type Writable } from 'svelte/store';

	export let maybeStore: Writable<number> | undefined;
	export let optional: Writable<number | undefined>;
	export let anyStore: Writable<any>;
	export let unknownStore: Writable<unknown>;

	maybeStore?.update((n) => {
		n++;
	});

	optional.update((n) => {
		if (n === undefined) {
			return;
		}
		return n + 1;
	});

	anyStore.update((value) => {
		value.count++;
	});

	unknownStore.update(() => {});

	const { update } = writable(0);
	update((n) => {
		n++;
	});
</script>
