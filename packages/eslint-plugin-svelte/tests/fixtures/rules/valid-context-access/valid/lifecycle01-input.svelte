<script>
	import { beforeUpdate, getContext } from 'svelte';

	// It also runs during the initialization.
	beforeUpdate(() => {
		getContext('a');
	});
	// The promise of an async callback is ignored.
	const start = async () => () => getContext('b');
	start();
	new Promise((resolve) => resolve(getContext('c')));
</script>
