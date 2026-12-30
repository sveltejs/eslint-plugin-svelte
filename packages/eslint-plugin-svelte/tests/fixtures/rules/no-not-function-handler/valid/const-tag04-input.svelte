<script>
	import Dialog from './Dialog.svelte';
	function save() {
		alert('Saved');
	}
</script>

<Dialog>
	{@const save = 'Save changes?'}
	{save}
	<button slot="footer" on:click={save}>Save</button>
</Dialog>
<Dialog>
	{@const save = 'Save changes?'}
	{save}
	<svelte:fragment slot="footer"><button on:click={save}>Save</button></svelte:fragment>
</Dialog>
