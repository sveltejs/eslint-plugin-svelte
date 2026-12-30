<script>
	export let c = true;
</script>

<!-- Svelte before 5.22.5 writes `null !important` on the server: no fix -->
<div style={c ? 'color: red !important' : ''}>1</div>
<div style="{c ? '--accent: red !important' : ''}; color: var(--accent, blue)">2</div>
<!-- fix -->
<div style:color={c ? 'red' : null}>3</div>
