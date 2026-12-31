<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { resolve } from '$app/paths';

	let {
		pair,
		link,
		target,
		query
	}: {
		pair: [ResolvedPathname, string];
		link: { href: ResolvedPathname };
		target: `search?q=${string}`;
		query?: string;
	} = $props();
	const [first] = $derived(pair);
	const { href } = $derived(link);
	const text = $derived(query ?? '');
</script>

<a href={first ?? '/test'}>A tuple has the item</a>
<a href={href ?? '/test'}>The type has the property</a>
<a href={resolve(target) + '&page=2'}>The type has a query</a>
<a href="{resolve('/test')}{text && '?q=' + text}">The text can only be empty</a>
