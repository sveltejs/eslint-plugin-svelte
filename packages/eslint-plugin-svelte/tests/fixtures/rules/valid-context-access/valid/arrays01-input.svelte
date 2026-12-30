<script>
	import { getContext, onMount } from 'svelte';

	const values = ['a', 'b'].map((name) => getContext(name));
	const getters = ['a', 'b'].map((name) => () => getContext(name));
	getters[0]();
	for (const get of getters) get();

	const mixed = [...getters, () => {}];
	onMount(mixed[2]);
	const [, noop] = [() => getContext('a'), () => {}];
	onMount(noop);
	onMount(() => {
		console.log(values, mixed.length, getters.length);
	});
</script>

{#each getters as get}{get()}{/each}
