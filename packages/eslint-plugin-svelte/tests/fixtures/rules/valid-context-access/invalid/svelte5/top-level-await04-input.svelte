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
	await Promise.resolve();
	setContext('mode', 'local'); // error
	getContext('mode');
</script>
