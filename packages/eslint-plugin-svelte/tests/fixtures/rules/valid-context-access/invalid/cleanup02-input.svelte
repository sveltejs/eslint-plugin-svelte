<script>
	import { getContext, onMount } from 'svelte';

	function setup() {
		return () => getContext('a'); // error
	}
	onMount(setup);

	const cleanup = () => getContext('b'); // error
	const start = () => cleanup;
	const alias = start;
	onMount(alias);

	const both = () => {
		getContext('c'); // error
		return () => {
			getContext('d'); // error
		};
	};
	onMount(both);
</script>
