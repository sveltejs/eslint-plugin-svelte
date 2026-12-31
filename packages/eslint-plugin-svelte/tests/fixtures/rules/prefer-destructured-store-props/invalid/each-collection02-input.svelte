<script>
	import { writable } from 'svelte/store';
	const tree = writable({ roots: [{ children: [1, 2] }] });
	$: children = $tree.roots;
</script>

{children.length}
{#each $tree.roots as { children }}{children.length}{$tree.roots.length}{:else}{$tree.roots.length}{/each}
