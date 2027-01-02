<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	export let attrs: { href?: ResolvedPathname };
	export let missing: { href: ResolvedPathname } | undefined;
	export let titled: { title: string };
</script>

<a href="/raw" {...attrs}>Replaced in some cases</a>
<a href="/raw" {...titled}>The type has no href</a>
<a href="/raw" {...missing}>The object can be undefined</a>
