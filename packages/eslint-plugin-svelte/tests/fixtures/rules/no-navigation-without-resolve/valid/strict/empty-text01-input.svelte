<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	export let query: string;

	async function visit() {
		await goto(query && '#results');
		await goto(resolve('/test') + (query && '?page=2'));
	}
</script>

<button on:click={visit}>Search</button>
<a href="{resolve('/test')}{query && '?page=2'}">Results</a>
