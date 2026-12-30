<script>
	import { setContext, onMount } from 'svelte';

	function resetContext() {
		setContext('state', {}); // error
	}

	onMount(() => {
		resetContext();
		resetContext();
		onMount(() => {
			resetContext();
		});
	});
</script>

<button on:click={() => resetContext()}>Reset</button>
