<script>
	import { writable } from 'svelte/store';
	const id = 7;
	const children = writable({ 7: [{ id: 2 }, { id: 3 }] });
	const filters = writable({ color: 'red' });
	let colors = ['red', 'blue'];
</script>

{#each [1] as id}
	{#each $children[id] as { id }}{id}{/each}
{/each}
{#each [2] as id ($children[id])}{id}{/each}

{#each colors as color}
	<input type="radio" value={color} bind:group={$filters.color} />
{/each}
