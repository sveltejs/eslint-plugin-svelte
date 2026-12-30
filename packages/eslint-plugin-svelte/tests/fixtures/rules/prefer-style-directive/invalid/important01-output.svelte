<script>
	export let c = true;
</script>

<div style:color|important={c ? 'red' : null}>1</div>
<div style:color|important={c ? null : 'red'}>2</div>
<div style:width="1px" style="{c ? 'color: red !important' : ''}">3</div>
<div style:--accent|important={c ? 'red' : null} style="color: var(--accent, blue)">4</div>
<!-- It stays in the attribute: no fix -->
<div style="color: red !important">5</div>
<div style="color: red !important; width: 1px">6</div>
<!-- The text around the ternary: no fix -->
<div style="{c ? 'color: red' : ''} !important;">7</div>
<div style="{c ? 'color: red' : ''} !important; width: 1px">8</div>
<div style="width: 1px; {c ? 'color: red' : ''}{c ? 'height: 1px' : ''}">9</div>
<!-- An existing directive in another case: no fix -->
<div style={c ? 'COLOR: red !important' : ''} style:color="blue">10</div>
