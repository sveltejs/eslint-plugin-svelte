<script>
	import { derived } from 'svelte/store';
	import { source } from './source.js';

	const store = derived(source, (value) => value);
	let count = $derived(0);
</script>

{$store}{count}
