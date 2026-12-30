<script>
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<a href={new URL('/help', page.url.origin + '.example.com')}>Help</a>
<a href={new URL('/help', `${page.url.origin}${page.data.suffix}`)}>Help</a>
<a href={new URL(resolve('/help'), page.url.origin)}>Help</a>
<a href={new URL('https://svelte.dev', page.url.origin)}>Svelte</a>
