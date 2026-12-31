<script>
	import { getContext, onMount } from 'svelte';

	export const save = () => getContext('a'); // error
	export function open() {
		getContext('b'); // error
	}
	export const setup = () => () => getContext('c'); // error
	onMount(setup);
	export const get = getContext;
	setTimeout(() => get('d')); // error
</script>

<button on:click={save}>Save</button>
<button on:click={open}>Open</button>
