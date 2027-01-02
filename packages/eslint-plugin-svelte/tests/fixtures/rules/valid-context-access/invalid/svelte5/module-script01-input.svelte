<script module>
	import { getContext } from 'svelte';

	const value = getContext('a'); // error
</script>

{value}
