<script>
	import { writable } from 'svelte/store';
	const id = 7;
	const children = writable({ 7: [{ id: 2 }, { id: 3 }] });
</script>

{#each $children[id] as { id }}{id}{/each}
{#each $children[id] as id, i (id)}{id}{/each}
{#each $children.id as { id }}{id}{/each}
