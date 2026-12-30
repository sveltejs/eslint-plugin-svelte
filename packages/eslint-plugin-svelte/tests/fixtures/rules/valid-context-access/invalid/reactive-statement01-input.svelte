<script>
	import { setContext } from 'svelte';

	export let value = 0;

	$: setContext('value', value); // error

	$: if (value) {
		setContext('other', value); // error
	}

	const update = () => setContext('update', value); // error
	$: update(value);
</script>
