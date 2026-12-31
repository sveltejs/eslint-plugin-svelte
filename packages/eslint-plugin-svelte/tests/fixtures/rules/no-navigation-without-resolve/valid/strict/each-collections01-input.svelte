<script>
	import { resolve } from '$app/paths';
	let { admin } = $props();
	let changed = [{ href: resolve('/home') }];
	if (admin) changed = [{ href: resolve('/home') }];
	const either = admin ? [{ href: resolve('/home') }] : [];
	const nested = [...(admin ? [{ href: resolve('/home') }] : []), ...changed];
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
