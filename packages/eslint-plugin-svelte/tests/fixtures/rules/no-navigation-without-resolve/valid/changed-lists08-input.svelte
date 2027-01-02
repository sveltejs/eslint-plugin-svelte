<script>
	import Component from './Component.svelte';

	let { metadata } = $props();
	let selected = $state();
	const link = $derived({ ...metadata, href: '/home' });
	const option = $derived({ ...metadata, href: '/home' });
	const custom = $derived({ ...metadata, href: '/home' });
</script>

<Component title={link.title} />
<select bind:value={selected}><option value={option.data}>Option</option></select>
<my-element data={custom.data}></my-element>
<a href={link.href}>Component</a>
<a href={option.href}>Value</a>
<a href={custom.href}>Custom element</a>
