<script>
	import { resolve, asset, base } from '$app/paths';
	import * as paths from '$app/paths';
	import { page } from '$app/state';

	const url = '/home';
	const item = { links: [{ href: '/home' }] };
</script>

{#each [url] as url}
	<a href={url}>Link</a>
{/each}
{#each item.links as item}
	<a href={item.href}>Link</a>
{/each}
{#each [base] as resolve}
	<a href={resolve('/unknown')}>Link</a>
	<a href="/home">Link</a>
{/each}
