<script>
	let { extra = [], admin } = $props();
	const after = [...extra, { href: '/home' }];
	const before = [{ href: '/home' }, ...extra];
	let changed = [{ href: '/home' }];
	if (admin) changed = [{ href: '/home' }];
	const either = admin ? [{ href: '/home' }] : [];
	const nested = [...(admin ? [{ href: '/home' }] : []), ...changed];
	const visible = $derived(changed.filter((link) => link.href));
	const titles = nested.map((link) => link.title);
</script>

{#each changed as link (link.href)}
	<a href={link.href}>Go</a>
{/each}
{#each either as link (link.href)}
	<a href={link.href}>Go</a>
{/each}
{#each nested as link (link.href)}
	<a href={link.href}>{titles}</a>
{/each}
{#each visible as link (link.href)}
	<a href={link.href}>Go</a>
{/each}
{#each changed ?? [] as link (link.href)}
	<a href={link.href}>Go</a>
{/each}
{#each after as link (link.href)}
	<a href={link.href}>Go</a>
{/each}
{#each before as link (link.href)}
	<a href={link.href}>Go</a>
{/each}
