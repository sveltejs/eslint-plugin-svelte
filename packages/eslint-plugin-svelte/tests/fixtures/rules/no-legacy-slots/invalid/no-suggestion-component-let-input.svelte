<script>
	import Card from './Card.svelte';
	import Heading from './Heading.svelte';
	import Row from './Row.svelte';
	const title = 'Hello';
</script>

<Card>
	<svelte:fragment slot="title"><Heading {title} let:title>{title}</Heading></svelte:fragment>
</Card>
<Card>
	{#snippet title()}Inner{/snippet}
	<div slot="header"><Heading {title} let:title>{title}</Heading></div>
</Card>
<Card>
	<div slot="body" let:form>
		<Row let:form>
			{form.label}
			<input slot="option" type="checkbox" value="a" bind:group={form.selected} />
			<b slot="nested"><input type="checkbox" value="a" bind:group={form.selected} /></b>
		</Row>
	</div>
</Card>
