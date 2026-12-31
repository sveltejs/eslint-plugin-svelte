<script>
	import { writable } from 'svelte/store';
	const { set: setHandler, ...handler } = writable(() => alert('Hello'));
	const list = [];
</script>

{#if true}
	{@const alias = $handler}
	<button onclick={$handler}>Run</button>
	<button onclick={alias}>Run</button>
	<button onclick={$list}>Run</button>
	<button onclick={() => setHandler(() => alert('Goodbye'))}>Change handler</button>
{/if}
