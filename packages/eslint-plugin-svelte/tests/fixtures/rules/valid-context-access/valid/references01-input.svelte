<script>
	import { getContext, onMount } from 'svelte';

	const ctx = getContext('ctx');
	const fn = getContext('fn');
	const { format } = getContext('format');

	onMount(() => {
		console.log(ctx);
		fn();
	});
	setTimeout(fn, 100);

	function onlyReferenced() {
		return getContext('a');
	}
	onMount(() => {
		console.log(onlyReferenced);
	});

	let replaced = () => getContext('a');
	replaced();
	replaced = () => {};
	onMount(() => replaced());

	function shadowed() {
		return getContext('a');
	}
	onMount(() => {
		const shadowed = () => {};
		shadowed();
	});
</script>

<p>{format(ctx)}</p>
<button on:click={fn}>Click</button>
