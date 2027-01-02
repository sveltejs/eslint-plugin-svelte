<script>
	import { getContext } from 'svelte';

	export let save = () => getContext('a');
	export let get = getContext;
	setTimeout(() => get('b'));
	let open = () => getContext('c');
	export { open };
	function replaced() {
		getContext('d');
	}
	replaced = () => {};
	export { replaced };
</script>

<button on:click={save}>Save</button>
<button on:click={open}>Open</button>
<button on:click={replaced}>Replaced</button>
