<script module>
	import { getContext } from 'svelte';

	export let save = () => getContext('a'); // error
	let open = () => getContext('b'); // error
	export { open };
	export let replaced = () => getContext('c');
	replaced = () => {};
</script>

<button onclick={save}>Save</button>
<button onclick={open}>Open</button>
<button onclick={replaced}>Replaced</button>
