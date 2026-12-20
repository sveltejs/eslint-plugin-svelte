<script>
	const attrs = { id: 'dismiss' };
	let type = 'button';
</script>

<button {...attrs} type="button">Cancel</button>
<button {...attrs} type="submit">Save</button>
<button {...attrs} {type}>Action</button>
<button {...attrs} bind:type>Bind</button>
