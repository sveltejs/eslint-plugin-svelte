<script>
	import Survey from './Survey.svelte';
	let answers = {};
</script>

<Survey>
	<p slot="outer" let:form><input type="radio" value="yes" bind:group={answers[form.name]} /></p>
	<p slot="each" let:form>
		{#each form.items as item}<input type="checkbox" value="yes" bind:group={item.answers} />{/each}
	</p>
	<p slot="value" let:form><input bind:value={form.answer} /></p>
</Survey>
