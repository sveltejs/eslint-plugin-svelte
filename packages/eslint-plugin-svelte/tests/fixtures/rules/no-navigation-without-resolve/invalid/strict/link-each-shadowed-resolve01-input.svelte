<script>
	import { resolve } from '$app/paths';
	import * as paths from '$app/paths';

	const functions = [(path) => path];
</script>

{#each functions as resolve}
	<a href={resolve('/a')}>Link</a>
{/each}
{#each [{ resolve: functions[0] }] as paths}
	<a href={paths.resolve('/a')}>Link</a>
	{#each [paths.resolve('/b')] as url}
		<a href={url}>Link</a>
	{/each}
{/each}
