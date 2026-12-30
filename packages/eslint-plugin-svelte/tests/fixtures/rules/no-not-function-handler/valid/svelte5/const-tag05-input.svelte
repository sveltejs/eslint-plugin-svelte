<script>
	import Dialog from './Dialog.svelte';
	function save() {
		alert('Saved');
	}
</script>

<Dialog>
	{@const save = 'Save changes?'}
	{save}
	{#snippet footer()}<button onclick={save}>Save</button>{/snippet}
</Dialog>
