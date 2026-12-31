<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { goto } from '$app/navigation';

	const paths: ResolvedPathname[] = ['/test', '/other'];
	const links: { href: ResolvedPathname }[] = [{ href: '/test' }];

	async function visit() {
		for (const path of paths) await goto(path);
		for (const { href } of links) await goto(href);
		for (const link of links) await goto(link.href);
		await goto(paths[0]);
	}
</script>

<button on:click={visit}>Visit</button>
{#each paths as path}
	<a href={path}>Item</a>
{/each}
