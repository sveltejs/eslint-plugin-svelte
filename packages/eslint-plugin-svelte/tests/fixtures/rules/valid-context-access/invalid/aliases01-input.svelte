<script context="module">
	import * as s from 'svelte';
	import { setContext as sc } from 'svelte';
	export async function load() {
		await 1;
		s.getContext('a');
	}
	export const later = () => setTimeout(() => sc('b', 1));
</script>

<script>
	const get = s.getContext;
	get('a');
	s.onMount(() => {
		get('b');
	});
	s['onMount'](() => {
		s['getContext']('b');
	});
	var g;
	if (g) g = () => sc('x', 1);
	s.onMount(() => {
		g();
	});
	$: {
		const local = () => sc('c', 1);
		local();
	}
	$: (() => s.getContext('d'))();
	$: fn = () => sc('e', 1);
	s.onMount(() => fn());
</script>
