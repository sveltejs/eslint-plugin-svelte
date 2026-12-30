<script>
	const is = 'my-button';
</script>

<button {is} on:focus={(e) => console.log(e.type)}>Test</button>
