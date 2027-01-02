<script>
	let { rel } = $props();
</script>

<a href="/admin" rel="{rel} external">After</a>
<a href="/admin" rel="external {rel}">Before</a>
<a href="/admin" rel={`${rel} external ${rel}`}>Between</a>
