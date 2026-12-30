<script>
	import { setContext } from 'svelte';

	let { remote = false, mode } = $props();

	// Svelte runs both branches of a statement in the same step.
	if (remote) {
		const data = await Promise.resolve(1);
		console.log(data);
	} else {
		setContext('mode', 'local');
	}
</script>
