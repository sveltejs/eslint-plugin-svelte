<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let { links, link }: { links: { href: ResolvedPathname }[]; link: { href: ResolvedPathname } } =
		$props();
</script>

<a href="/raw" {...links[0]}>The list can be empty</a>
<a href="/raw" {...link}>Always set</a>
