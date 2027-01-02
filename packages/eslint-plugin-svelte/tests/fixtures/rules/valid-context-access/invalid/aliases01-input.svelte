<script>
	import * as svelte from 'svelte';
	import { getContext as read, onMount } from 'svelte';

	const alias = read;
	const { getContext: destructured, onMount: mount } = svelte;
	let once = alias;
	mount(() => {
		alias('a'); // error
		destructured('b'); // error
		once('c'); // error
		svelte.getContext('d'); // error
		svelte['getContext']('e'); // error
	});
	const hook = onMount;
	hook(() => read('f')); // error
</script>
