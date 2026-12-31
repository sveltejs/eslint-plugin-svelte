<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	type Link = { href: ResolvedPathname };

	let { links, link, pair }: { links: Link[]; link: Link; pair: [Link, Link] } = $props();
</script>

<a href="/raw" {...links[0]}>The list can be empty</a>
<a href="/raw" {...link}>Always set</a>
<a href="/raw" {...pair[0]}>A tuple has the item</a>
