<script>
	export let c = true;
	export let gap = 4;
</script>

<!-- Svelte also rewrites what stays in the attribute: no fix for the other declarations -->
<div style="padding: 4px /* {gap}px */ 8px; color: red">1</div>
<div style="margin: 1px/* vertical */2px; color: red">2</div>
<div style="position: sticky; position: -webkit-sticky; color: red">3</div>
<div style="margin-top: 8px; {c ? 'margin: 4px; margin-top: 2px' : ''}; color: red">4</div>
<div style="background: url(data:image/png;base64,AAAA); color: red">5</div>
<!-- One of two overlapping properties can be updated alone: no fix -->
<div style="margin: {gap}px; margin-top: 1px; {c ? 'color: red' : ''}">6</div>
<div style="margin: 4px; padding: {c ? 0 : 2}px" style:margin-top={c ? '0' : null}>7</div>
<div style="padding: {gap}px" style:margin="4px" style:margin-top={c ? '0' : null}>8</div>
<div style:margin-top="1px" style="margin: 4px; color: red">9</div>
<!-- Static values keep the order: fix one after the other -->
<div style="margin: 4px; margin-top: 1px" style:color="red">10</div>
<div style:margin="4px" style="color: red" style:margin-top="1px">11</div>
