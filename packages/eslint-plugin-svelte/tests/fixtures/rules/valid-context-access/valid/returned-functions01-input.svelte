<script>
	import { getContext, onMount } from 'svelte';

	const createGetter = () => () => getContext('a');
	const get = createGetter();
	get();
	createGetter()();

	onMount(() => {
		createGetter();
	});
	// The promise of an async callback is ignored.
	onMount(async () => () => getContext('a'));

	const action = () => ({
		update() {
			getContext('a');
		}
	});
</script>

<p use:action={1}>text</p>
