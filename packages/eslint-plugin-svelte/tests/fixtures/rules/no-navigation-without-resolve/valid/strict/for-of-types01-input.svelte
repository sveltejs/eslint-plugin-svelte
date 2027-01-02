<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { goto } from '$app/navigation';

	export let urls: ResolvedPathname[];

	async function visit(links: { href: ResolvedPathname }[]) {
		for (const url of urls) await goto(url);
		for (const { href } of links) await goto(href);
	}
</script>

<button on:click={() => visit([])}>Visit</button>
