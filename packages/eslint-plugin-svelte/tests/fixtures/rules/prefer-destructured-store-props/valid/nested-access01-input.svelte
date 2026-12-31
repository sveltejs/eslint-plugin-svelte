<script>
	import { writable } from 'svelte/store';
	const labels = writable({ a: 'Alpha', b: 'Beta' });
	const selected = writable([{ key: 'a' }, { key: 'b' }]);
</script>

{#each ['From', 'To'] as key, i}
	{key}: {$labels[$selected[i].key]}
{/each}
