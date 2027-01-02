<script>
	import { goto } from '$app/navigation';
	import * as paths from '$app/paths';

	const { resolve } = paths;
	const r = resolve;
	const wrapped = $derived(r('/a'));

	goto(paths.resolve('/a'));
	goto(resolve('/a'));
	goto(r('/a') + '?q');
	goto(wrapped);
	goto(paths.base + '/a');
</script>
