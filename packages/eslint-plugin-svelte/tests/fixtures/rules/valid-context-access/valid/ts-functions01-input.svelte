<script lang="ts">
	import { getContext } from 'svelte';

	function now<T>(callback: () => T) {
		return callback();
	}
	const run = now<string>;
	run(() => getContext<string>('user'));

	function call(callback: () => void): void;
	function call(callback: () => void, count: number): void;
	function call(callback: () => void, count = 1) {
		for (let i = 0; i < count; i++) callback();
	}
	call(() => getContext('user'));
</script>
