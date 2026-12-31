<script>
	import { goto } from '$app/navigation';
	import { asset } from '$app/paths';

	let { data } = $props();
	const next = $derived(data.next ?? '/home');
	function go() {
		goto(next);
	}
	const files = [{ href: '/docs' }, { href: asset('/manual.pdf') }];
	const links = [{ href: '/home' }, { label: 'No link' }];
	const paths = new Set();
	for (const link of links) paths.add(link.href);
</script>

<button onclick={go}>Go</button>
{#if files.length}
	{#each files as file (file.href)}
		<a href={file.href}>All items</a>
		<a {...file}>All items</a>
	{/each}
{/if}
{#each links as link (link)}
	{#if link.href}<a href={link.href}>Home</a>{/if}
{/each}
