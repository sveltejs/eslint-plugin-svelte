<script>
	import { preloadCode } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	let { cond } = $props();
	const url = new URL(resolve('/blog'), page.url);
	const { href } = page.url;

	function load() {
		preloadCode(page.url.href);
		preloadCode(page.url.toString());
		preloadCode(page.url);
		preloadCode(url.href);
		preloadCode(url.toString());
		preloadCode(url);
		preloadCode(cond ? url.href : resolve('/blog'));
		preloadCode(`${url.href}`);
	}
</script>

<button onclick={load}>Load</button>
