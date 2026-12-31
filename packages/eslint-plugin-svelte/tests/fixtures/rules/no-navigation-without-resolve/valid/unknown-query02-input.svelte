<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { resolve } from '$app/paths';

	const path = '/test?sort=name' as ResolvedPathname;
	const link: ResolvedPathname = `${resolve('/test')}?sort=name` as ResolvedPathname;
</script>

<a href={path + '&page=2'}>Assertion</a>
<a href={link + '&page=2'}>Declaration</a>
