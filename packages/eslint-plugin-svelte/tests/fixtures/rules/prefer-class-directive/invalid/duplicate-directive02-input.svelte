<script>
	export let a;
	export let b;
</script>

<div class="{a ? 'x' : 'y'} {b ? 'y' : 'z'}">1</div>
<div class="{a ? 'x' : 'y'} {b ? 'z' : 'w'}">2</div>
