<script>
	import { writable } from 'svelte/store';
	const team = writable(null);
</script>

{#each $team?.players ?? [] as { name }}
	<p>{name} plays for {$team.name}</p>
{/each}
