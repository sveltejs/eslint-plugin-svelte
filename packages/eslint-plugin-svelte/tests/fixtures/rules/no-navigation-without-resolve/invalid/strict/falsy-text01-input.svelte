<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	let { page } = $props();

	function go() {
		goto(resolve('/search') + ((page && '?page=' + page) ?? ''));
	}
</script>

<button onclick={go}>Go</button>
