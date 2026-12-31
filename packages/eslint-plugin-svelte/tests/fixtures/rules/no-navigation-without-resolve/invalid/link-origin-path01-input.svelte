<script>
	import { page } from '$app/state';
	import { goto } from '$app/navigation';

	let { slug } = $props();
	const { origin } = page.url;
	function open() {
		goto(page.url.origin + '/docs');
		goto(location.origin + '/docs');
		goto(`${window.location.origin}/docs/${slug}`);
		goto(new URL(location.origin + '/docs'));
	}
</script>

<a href="{page.url.origin}/docs" onclick={open}>Docs</a>
<a href={origin + '/docs'}>Docs</a>
