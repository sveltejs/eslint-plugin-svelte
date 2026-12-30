<script>
	export let x;
	export let y;
</script>

<div style="transform: translateX({x}px) /* translateY({y}px) */ scale(1)">1</div>
<div style="transform: translateX({x}px) /* translateX({x}px) */ scale(1)">2</div>
<div style="transform: /* translateX({x}px) */ translateX({x}px) scale(1)">3</div>
<div style="transform: translateX({x}px) /* comment */ scale(1)">4</div>
