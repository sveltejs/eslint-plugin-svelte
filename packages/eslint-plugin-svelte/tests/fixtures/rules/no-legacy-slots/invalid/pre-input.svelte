<script>
	import Greeting from './Greeting.svelte';
</script>

<pre><Greeting><em slot="name">world</em></Greeting></pre>

<style>
	em {
		color: red;
	}
</style>
