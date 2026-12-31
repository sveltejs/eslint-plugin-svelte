<script>
	export let a;
	export let b;
</script>

<div class="{a ? 'x' : 'y'} {b ? 'y' : 'z'}">1</div>
<div class="{b ? 'z' : 'w'}" class:x={a} class:y={!a}>2</div>
