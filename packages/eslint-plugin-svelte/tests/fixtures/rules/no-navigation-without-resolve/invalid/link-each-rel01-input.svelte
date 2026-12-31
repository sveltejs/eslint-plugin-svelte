<script>
	const links = [{ href: '/docs' }, { href: '/backend', rel: 'external' }];
	const flags = [
		{ href: '/docs', external: false },
		{ href: '/backend', external: true }
	];
	const forms = [{ action: '/save' }, { action: '/backend', rel: 'external' }];
</script>

{#each links as link (link.href)}
	<a href={link.href} rel={link.rel}>Go</a>
{/each}
{#each links as { href, rel } (href)}
	<a {href} {rel}>Go</a>
{/each}
{#each flags as link (link.href)}
	<a href={link.href} rel={link.external ? 'external' : undefined}>Go</a>
	<a href={link.href} rel={link.external && 'external'}>Go</a>
	<a href={link.href} rel={!link.external ? 'noopener' : 'external noopener'}>Go</a>
{/each}
{#each forms as form (form.action)}
	<form action={form.action} rel={form.rel}></form>
{/each}
