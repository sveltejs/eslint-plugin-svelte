<script lang="ts">
	import Survey from './Survey.svelte';
</script>

<Survey>
	<p slot="option" let:form><input type="radio" value="yes" bind:group={form!.answer} /></p>
	<p slot="other" let:form><input type="radio" value="yes" bind:group={(form as any).answer} /></p>
</Survey>
