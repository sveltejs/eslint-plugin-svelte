<script context="module">
	import { getContext, setContext } from 'svelte';

	const KEY = Symbol();
	const response = await fetch('/api');

	export function getMyContext() {
		return getContext(KEY);
	}

	function initMyContext(value) {
		setContext(KEY, value);
	}
</script>

<script>
	initMyContext(42);
	setContext('response', response);
</script>
