<svelte:options runes />

<script>
	import Link from './Link.svelte';
</script>

<svelte:component href=/docs/ this={Link}>Docs</svelte:component>
<svelte:component href=/docs/ this={Link} class="a">Docs</svelte:component>
<svelte:component href=/docs/ this={Link} />
<svelte:component href=/docs/ this={Link}/>
<svelte:component href=/docs this={Link}>Docs</svelte:component>
<svelte:component href="/docs/" this={Link}>Docs</svelte:component>
