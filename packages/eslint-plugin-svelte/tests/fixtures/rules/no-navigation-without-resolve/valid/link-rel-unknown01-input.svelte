<script>
	let { rel, rest } = $props();

	const links = [
		{ href: '/other-app', rel: 'external', kind: 'external' },
		{ href: 'https://svelte.dev', rel: '', kind: 'internal' }
	];
</script>

<a href="/other-app" {rel}>Prop</a>
<a href="/other-app" {...rest}>Spread</a>
<a href="/other-app" rel="nofollow" {...rest}>Spread after rel</a>
<a href="/other-app" {...rest} rel="external">Spread before rel</a>
{#each links as link (link.href)}
	<a href={link.href} rel={link.rel}>Each</a>
	<a href={link.href} rel={link.kind === 'external' ? 'external' : 'noopener'}>Each</a>
	{#each [1, 2] as i (i)}
		<a href={link.href} rel={link.rel}>{i}</a>
	{/each}
{/each}
