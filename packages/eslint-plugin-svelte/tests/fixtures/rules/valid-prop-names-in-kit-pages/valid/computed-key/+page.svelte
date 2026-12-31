<script>
	const key = 'foo';
	export let { [key]: data } = { foo: 1 };
</script>

{data}
