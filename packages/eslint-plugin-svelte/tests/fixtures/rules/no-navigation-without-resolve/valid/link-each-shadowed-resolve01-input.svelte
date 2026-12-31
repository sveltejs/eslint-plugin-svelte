<script>
	import { asset, resolve } from '$app/paths';
	import * as paths from '$app/paths';

	const route = resolve;
</script>

{#each [asset('/guide.pdf'), asset('/map.pdf')] as asset}
	<a href={asset}>Download</a>
{/each}
{#each [{ route: route('/a') }] as { route }}
	<a href={route}>Link</a>
{/each}
{#each [paths.resolve('/a')] as paths, resolve}
	<a href={paths}>{resolve}</a>
{/each}
