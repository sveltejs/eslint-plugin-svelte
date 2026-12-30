<script>
	import { getContext, onMount } from 'svelte';

	onMount(() => () => getContext('bus').disconnect()); // error

	onMount(() => {
		return function () {
			getContext('a'); // error
		};
	});

	const cleanup = () => getContext('b'); // error
	onMount(() => cleanup);

	function start() {
		const stop = () => getContext('c'); // error
		return stop;
	}
	onMount(start);
	onMount(() => start());

	const action = () => ({
		destroy() {
			getContext('d'); // error
		}
	});
</script>

<p use:action>text</p>
