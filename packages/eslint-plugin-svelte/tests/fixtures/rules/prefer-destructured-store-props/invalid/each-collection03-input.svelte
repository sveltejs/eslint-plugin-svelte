<script>
	import { writable } from 'svelte/store';
	const tree = writable({ children: [{ name: 'a', children: [] }], total: 1 });
	$: ({ total: sum } = $tree);
</script>

{sum}
{#each $tree.children as { name, children }}
	<input bind:value={name} />
	{children.length}
{/each}
{#each [1] as sum}{sum}{$tree.total}{/each}
