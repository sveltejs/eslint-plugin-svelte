<script>
	import { asset, resolve } from '$app/paths';

	let { slug, preview } = $props();
	const site = preview ? 'https://preview.example.com' : '';
</script>

<a href={resolve(`blog/${slug}?show=1`) + '&page=2'}>Query after a parameter</a>
<a href="{site || 'https://svelte.dev'}/docs">Empty string before ||</a>
<a href={asset('manual.pdf')}>File</a>
