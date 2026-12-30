<script>
	import { preloadCode } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	let { preview } = $props();
	const url = page.url;
	function load() {
		preloadCode(preview ? page.url.href : resolve('/home'));
		preloadCode(preview || new URL(resolve('/home'), page.url).href);
		preloadCode(url.href);
		preloadCode(location.href);
		preloadCode(new URL(preview, page.url));
	}
</script>

<button onclick={load}>Load</button>
