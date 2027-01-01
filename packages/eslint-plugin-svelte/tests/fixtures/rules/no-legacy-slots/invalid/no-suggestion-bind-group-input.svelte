<script>
	import Survey from './Survey.svelte';
</script>

<Survey>
	<input slot="option" let:form type="radio" value="yes" bind:group={form.answer} />
</Survey>
<Survey>
	<p slot="nested" let:form><input type="radio" value="yes" bind:group={form.answers[form.index]} /></p>
	<p slot="alias" let:form={f}><input type="radio" value="yes" bind:group={f.answer} /></p>
	<p slot="pattern" let:form={{ answers }}>
		{#if answers}<input type="radio" value="yes" bind:group={answers.first} />{/if}
	</p>
	<svelte:fragment slot="fragment" let:form>
		<input type="radio" value="yes" bind:group={form.answer} />
	</svelte:fragment>
</Survey>
