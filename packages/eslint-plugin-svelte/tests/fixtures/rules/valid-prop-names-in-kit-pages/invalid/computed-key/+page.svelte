<script>
	const key = 'data';
	export let { [key]: pageData } = { data: {} };
	export let { [key]: withDefault = 1, [key + 1]: form } = { data: {} };
	export let { [key]: { nested, params } } = { data: {} };
</script>

{pageData.title}{withDefault}{form}{nested}{params}
