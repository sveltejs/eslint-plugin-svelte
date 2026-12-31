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
<!-- An update can set one of two overlapping properties without the other: no fix -->
<div style="margin: {gap}px; margin-top: 1px">6</div>
<div style="margin-top: {gap}px; margin: 1px">7</div>
<div style="margin: 4px; {c ? 'margin-top: 0' : ''}">8</div>
<!-- Static values keep the order: fix -->
<div style:margin="4px" style:color="red" style:margin-top="1px">9</div>
