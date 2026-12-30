<script>
	import { writable } from 'svelte/store';
	const selection = writable(null);
	const other = writable({ a: 1, b: 2 });
</script>

{#each ['Alice', 'Bob'] as name}
	<p class:active={$selection && name === $selection.name}>{name}</p>
{/each}
{$selection != null ? $selection.name : ''}
{#if !$selection}
	-
{:else}
	{$selection.name}
{/if}
{$selection?.id && $selection.name}
{$other.a && $other.b}
