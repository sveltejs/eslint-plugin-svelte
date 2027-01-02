<script>
	import { goto } from '$app/navigation';
	import { asset, resolve } from '$app/paths';

	let { id, ok } = $props();
	const links = [resolve('/a'), resolve('/b')];

	goto(resolve('/a'));
	goto(`${resolve('/a')}?id=${id}`);
	goto(ok ? resolve('/a') : '#top');
	goto('');
</script>

<a href="https://svelte.dev">Absolute</a>
<a href={asset('/manual.pdf')}>File</a>
<a href={ok ? resolve('/a') : undefined}>Optional</a>
<a href="/other-app" rel="external">External</a>
{#each links as href (href)}
	<a {href}>Link</a>
{/each}
