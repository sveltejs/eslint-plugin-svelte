<script>
	import { resolve, asset, base } from '$app/paths';
	import * as paths from '$app/paths';
	import { page } from '$app/state';

	const url = resolve('/home');
	const item = { links: [{ href: resolve('/home') }] };
</script>

{#each [url] as url}
	<a href={url}>Link</a>
{/each}
{#each item.links as item}
	<a href={item.href}>Link</a>
{/each}
{#each [asset('/guide.pdf'), asset('/map.pdf')] as asset}
	<a href={asset}>Download</a>
{/each}
{#each [paths.resolve('/home')] as paths}
	<a href={paths}>Link</a>
{/each}
{#each [`${base}/home`] as base}
	<a href={base}>Link</a>
{/each}
{#each [page.url] as page}
	<a href={page}>Link</a>
{/each}
