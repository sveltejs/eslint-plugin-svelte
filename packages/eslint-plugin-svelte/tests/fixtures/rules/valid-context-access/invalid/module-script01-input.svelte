<script context="module">
	import { getContext } from 'svelte';

	const value = getContext('a'); // error

	function helper() {
		getContext('b'); // error
	}
	helper();
</script>

{value}
