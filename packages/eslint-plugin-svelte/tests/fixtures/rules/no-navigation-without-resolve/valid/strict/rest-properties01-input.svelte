<script>
	import { resolve } from '$app/paths';

	let { href, rel, links, ...attrs } = $props();
	const { href: home, rel: homeRel, ...others } = $derived(links[0]);
</script>

<a href={resolve('/test')} {...attrs}>Props</a>
<a href={resolve('/test')} {...others}>Variable</a>
<b class={attrs.class}>Read</b>
{#each links as { href, rel, ...rest }}
	<a href={resolve('/test')} {...rest}>Item</a>
{/each}
{#snippet button({ href, rel, ...rest })}
	<a href={resolve('/test')} {...rest}>Parameter</a>
{/snippet}
