<script>
	import { getContext, setContext } from 'svelte';

	let { remote } = $props();

	// The initializer is evaluated before the default values.
	const { theme = await Promise.resolve('light') } = getContext('settings') ?? {};
	const [first = await Promise.resolve(1)] = getContext('items') ?? [];

	try {
		if (remote) {
			let data = await Promise.resolve(1);
			console.log(data, theme, first);
		} else {
			getContext('mode');
		}
	} finally {
		console.log('done');
	}
</script>
