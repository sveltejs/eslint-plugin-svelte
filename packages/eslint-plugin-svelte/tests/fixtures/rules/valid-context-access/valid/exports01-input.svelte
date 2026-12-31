<script>
	import { getContext } from 'svelte';

	export let save = () => getContext('a');
	export let get = getContext;
	setTimeout(() => get('b'));
</script>

<button on:click={save}>Save</button>
