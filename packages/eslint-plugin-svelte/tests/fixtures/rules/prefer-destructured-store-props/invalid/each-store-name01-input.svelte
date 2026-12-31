<script>
	import { writable } from 'svelte/store';
	const folder = writable({ children: [{ name: 'Inbox' }] });
</script>

{#each $folder.children as folder}
	<input bind:value={folder.name} />
{/each}
