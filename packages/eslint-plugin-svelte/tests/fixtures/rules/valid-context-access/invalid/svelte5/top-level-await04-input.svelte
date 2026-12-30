<script>
	import { getContext, setContext } from 'svelte';

	let { remote = false } = $props();

	if (remote) {
		const data = await Promise.resolve(1);
		getContext('data'); // error
		console.log(data);
	} else {
		getContext('mode');
	}
	// The next statement runs in another step, even if the `await` is not reached.
	setContext('mode', 'local'); // error
	getContext('mode');
</script>
