<script>
	let { a, b } = $props();
</script>

<!-- The first class is "xNaN". -->
<div class="x{null + undefined}">1</div>
<div class="x{a + b}">2</div>
<div class="x{a + (b ? 'y' : null)}">3</div>
