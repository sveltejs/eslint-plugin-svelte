<script>
	const action = () => {};
	const handler = () => {};
</script>

<input use:action on:focus={handler} />
<div {@attach action} on:click={handler} use:action></div>
<div on:focusin={handler} use:action><input /></div>
<div on:focusin use:action><input /></div>
