<script>
	import Card from './Card.svelte';
	import Heading from './Heading.svelte';
	import Row from './Row.svelte';
</script>

<Card>
	<p slot="item" let:item>{item}</p>
	<div slot="title"><Heading let:text>{text}</Heading></div>
	<div slot="body"><Row let:form><input type="checkbox" value="a" bind:group={form.selected} /></Row></div>
</Card>
