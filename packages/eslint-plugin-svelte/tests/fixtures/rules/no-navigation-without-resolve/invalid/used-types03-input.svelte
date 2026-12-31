<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let { target }: { target?: ResolvedPathname } = $props();
	const key = 'about';
	const nav = $derived({ 'home-page': target ?? '/test', [key]: target ?? '/test' });
	const { 'home-page': home, [key]: about } = $derived(nav);
</script>

<a href={home}>Quoted key</a>
<a href={about}>Computed key</a>
