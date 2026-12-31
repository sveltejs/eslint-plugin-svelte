<script>
	import { page } from '$app/state';
	import { base, resolve } from '$app/paths';
	import { goto } from '$app/navigation';

	let { suffix } = $props();
	function open() {
		goto(location.origin + resolve('/docs'));
		goto(location.origin + base + '/docs');
		goto(page.url.origin + suffix + '/docs');
		goto(page.url.origin + '.example.com/docs');
		goto(page.url.origin);
	}
</script>

<a href="{page.url.origin}{suffix}/docs" onclick={open}>Docs</a>
<a href="{page.url.origin}/docs" rel="external">Docs</a>
