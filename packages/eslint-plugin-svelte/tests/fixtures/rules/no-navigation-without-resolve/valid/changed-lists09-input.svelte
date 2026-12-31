<script>
	let { metadata } = $props();
	const item = $derived({ ...metadata, href: '/home' });
	const spread = $derived({ data: { ...metadata, href: '/home' } });
	const button = $derived({ ...metadata, href: '/home' });
	const option = $derived({ ...metadata, href: '/home' });
</script>

<slot data={item.data} />
<slot name="spread" {...spread.data} />
<button is="my-button" data={button.data}>Button</button>
<select><option __value={option.data}>Option</option></select>
<a href={item.href}>Slot</a>
<a href={spread.data.href}>Slot with a spread</a>
<a href={button.href}>Custom element</a>
<a href={option.href}>Value</a>
