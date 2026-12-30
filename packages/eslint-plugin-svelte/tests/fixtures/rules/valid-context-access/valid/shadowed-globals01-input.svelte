<script>
	import { getContext } from 'svelte';
	import { setTimeout, on } from './scheduler.js';

	setTimeout(() => getContext('a'));
	on(document, 'click', () => getContext('a'));

	function other(getContext) {
		setInterval(() => getContext('a'));
	}
</script>
