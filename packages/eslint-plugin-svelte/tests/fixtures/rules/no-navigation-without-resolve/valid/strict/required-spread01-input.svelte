<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { resolve } from '$app/paths';

	export let required: { href: ResolvedPathname };
	export let optional: { href?: ResolvedPathname };
</script>

<a href="/raw" {...required}>Always replaced</a>
<a href={resolve('/test')} {...optional}>Both are resolved</a>
<a {...optional}>No other value</a>
