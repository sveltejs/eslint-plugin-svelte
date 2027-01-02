<script>
	import { goto, pushState, replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';

	let { ready } = $props();
	const target = ready ? resolve('/home') : undefined;

	goto(target);
	pushState(null, {});
	replaceState(ready && resolve('/home'), {});
</script>
