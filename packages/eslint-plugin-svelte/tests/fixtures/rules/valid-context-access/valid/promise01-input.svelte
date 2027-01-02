<script>
	import { getContext } from 'svelte';

	getContext('promise').then(() => {});
	fetchData(getContext('id')).then(() => {});
	Promise.resolve(getContext('a')).finally(() => {});
	Promise.resolve().then(getContext('callback'));
</script>
