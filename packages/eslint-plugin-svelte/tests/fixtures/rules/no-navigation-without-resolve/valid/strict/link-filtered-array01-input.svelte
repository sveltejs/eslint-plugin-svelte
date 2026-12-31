<script>
	import { resolve } from '$app/paths';
	let { show } = $props();
	const links = [{ href: resolve('/home'), visible: show }];
	const visible = $derived(links.filter((link) => link.visible));
</script>

<a href={visible[0]?.href}>Go</a>
<a href={visible.at(0)?.href}>Go</a>
<a href={visible.find((link) => link.href)?.href}>Go</a>
<a href={links.filter((link) => link.visible).slice(0, 1)[0]?.href}>Go</a>
{#each visible as link (link.href)}
	<a href={link.href}>Go</a>
{/each}
