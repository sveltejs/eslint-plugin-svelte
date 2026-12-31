<script>
	import { writable } from 'svelte/store';
	const count = writable(0);
	$: $count = 1;
	$: [$count] = [];
	$: ({ a: $count = 1 } = {});
	$: $undeclared = 1;
	$: a$ = 1;
</script>
