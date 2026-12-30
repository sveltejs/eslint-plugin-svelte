<script>
	import { getContext, setContext } from 'svelte';

	export const first = await Promise.resolve(1),
		second = setContext('second', 2); // error
	const { a = await Promise.resolve(1), b = getContext('b') } = {}; // error
	const third = getContext('third');
</script>
