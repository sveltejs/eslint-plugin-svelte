<script>
	import { getContext, setContext } from 'svelte';

	// These calls fail, but the rule does not check the order in a statement.
	export const first = await Promise.resolve(1),
		second = setContext('second', 2);
	const b = (await Promise.resolve(null)) ?? getContext('b');
	const third = getContext('third');
</script>
