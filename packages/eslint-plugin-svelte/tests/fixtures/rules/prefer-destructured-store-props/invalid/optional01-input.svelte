<script>
	import { writable } from 'svelte/store';
	const profile = writable(null);
</script>

{$profile?.name}
{$profile?.name.first}
{$profile?.['name']}
{#each ['Alice', 'Bob'] as name}
	<p class:active={name === $profile?.name}>{name}</p>
{/each}
