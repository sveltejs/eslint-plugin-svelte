<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { resolve } from '$app/paths';

	type Link = { kind: 'route'; href: string } | { kind: 'ready'; href: ResolvedPathname };
	const links: Link[] = [
		{ kind: 'route', href: '/raw' },
		{ kind: 'ready', href: resolve('/test') as ResolvedPathname }
	];
	let { useBase } = $props();
	const link = useBase ? resolve : (path: ResolvedPathname) => path;
</script>

<a href={links[0].href}>Only a string</a>
<a href={link('/test')}>Resolved only in some cases</a>
