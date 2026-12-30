<script>
	import { preloadCode } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const preview = false;
	const target = preview ? page.url.href : resolve('/home');
	function load() {
		preloadCode(target);
		preloadCode(resolve('/home') || page.url.href);
		preloadCode(resolve('/home') ?? new URL('/home', page.url).href);
		preloadCode(new URL(resolve('/home'), page.url).pathname);
	}
</script>

<button onclick={load}>Load</button>
