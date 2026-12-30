<script>
	import { preloadCode } from '$app/navigation';
	import { base, resolve } from '$app/paths';
	import { page } from '$app/state';

	const target = page.url.pathname;

	function load() {
		preloadCode(page.url.pathname);
		preloadCode(target);
		preloadCode(resolve('/blog'));
		preloadCode(base + '/blog');
	}
</script>

<button onclick={load}>Load</button>
