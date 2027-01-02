<script lang="ts">
	let { ready }: { ready: boolean } = $props();
	const text = 'false';
	const zero = 0;
</script>

<a href={(ready && '#intro') || '/home'}>False from the left side</a>
<a href={text && '/home'}>A text is truthy</a>
<a href={zero || '/home'}>Zero is falsy</a>
