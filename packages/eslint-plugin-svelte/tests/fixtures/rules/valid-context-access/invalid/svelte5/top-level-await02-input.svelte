<script>
	import { getContext, setContext } from 'svelte';

	let { denied = false } = $props();
	setContext('before', 1);
	const data = (await Promise.resolve(null)) ?? getContext('a'); // error
	const { value = getContext('b') } = await Promise.resolve({}); // error
	if (denied) {
		await Promise.resolve();
		getContext('c'); // error
		throw new Error('denied');
	}
	setContext('ready', true); // error
	const init = () => setContext('d', 1); // error
	init();
</script>

<p>{data} {value}</p>
