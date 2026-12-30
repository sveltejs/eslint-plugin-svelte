<script>
	export let c = true;
	export let w = '1px';
</script>

<!-- `!important`: no fix for the whole element -->
<div style={c ? 'color: red!important' : ''}>1</div>
<div style={c ? '' : 'color: red ! important'}>2</div>
<div style="width: 1px; {c ? 'color: red !important' : ''}">3</div>
<div style="color: red !important">4</div>
<div style="color: red !important; width: {w}">5</div>
<!-- The text around the ternary: no fix -->
<div style="{c ? 'color: red' : ''} !important;">6</div>
<div style="{c ? 'color: red' : ''} !important; width: 1px">7</div>
<div style="width: 1px; {c ? 'color: red' : ''}{c ? 'height: 1px' : ''}">8</div>
<!-- An existing directive in another case: no fix -->
<div style={c ? 'COLOR: red' : ''} style:color="blue">9</div>
