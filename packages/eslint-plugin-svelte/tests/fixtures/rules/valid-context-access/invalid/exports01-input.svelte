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

	function close() {
		getContext('e'); // error
	}
	const remove = () => getContext('f'); // error
	export { close, remove as removeItem };
	export { getContext };
	setTimeout(() => getContext('g')); // error
</script>

<button on:click={save}>Save</button>
<button on:click={open}>Open</button>
<button on:click={close} on:focus={remove}>Close</button>
