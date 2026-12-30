<script>
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';

	let { local } = $props();

	goto(base ? '/' : base);
	goto(!base ? base : '/');
	goto(local ? base : '/');
</script>
