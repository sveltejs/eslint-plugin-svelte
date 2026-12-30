<script>
	import { writable } from 'svelte/store';
	const items = writable([1, 2, 3]);
	const filters = [(n) => n > 1, (n) => n > 2];
</script>

{#each filters as filter}
	<p>{$items.filter(filter).length} {$items.length}</p>
{/each}
