<script lang="ts">
	import { getContext } from 'svelte';

	function later<T>(callback: () => T) {
		setTimeout(callback, 0);
	}
	const schedule = later<string>;
	schedule(() => getContext<string>('user')); // error

	function defer(callback: () => void): void;
	function defer(callback: () => void, ms: number): void;
	function defer(callback: () => void, ms = 0) {
		setTimeout(callback, ms);
	}
	defer(() => getContext('user')); // error
</script>
