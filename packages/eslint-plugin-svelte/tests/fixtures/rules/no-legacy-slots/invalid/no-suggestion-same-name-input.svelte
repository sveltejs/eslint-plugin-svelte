<script>
	import Card from './Card.svelte';
	import Heading from './Heading.svelte';
	import Row from './Row.svelte';
	export let book;
	const title = 'Hello';
</script>

<Card>
	<Heading slot="title" label={title.toUpperCase()}>{@const title = book.title}{title}</Heading>
</Card>
<Card>
	<div slot="body" let:form>
		<Row>
			{@const form = { label: 'Nested' }}
			{form.label}
			<input slot="option" type="checkbox" value="a" bind:group={form.selected} />
		</Row>
	</div>
</Card>
<Card>
	{#snippet title()}Inner{/snippet}
	<Heading slot="header" label={title}>{@const title = book.title}{title}</Heading>
</Card>
<Card>
	<p slot="shadow" let:item>{#each item as item}{item}{/each}</p>
	<p slot="each">{#each book as each}{each}{/each}</p>
</Card>
