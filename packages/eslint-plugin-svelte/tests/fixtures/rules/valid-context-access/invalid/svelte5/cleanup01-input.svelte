<script>
	import { getContext } from 'svelte';

	const setup = () => {
		getContext('a');
		return () => getContext('b'); // error
	};
	$effect(setup);

	function setupBefore() {
		return () => getContext('c'); // error
	}
	$effect.pre(setupBefore);
</script>
