<script>
	export let w = '5px';
	export let c = true;
</script>

<!-- `margin` overrides `margin-top`: no fix -->
<div style="margin-top: {w}; {c ? 'margin: 1px' : 'margin: 2px'}">1</div>
<div style:margin="1px" style="margin-top: {w}">2</div>
<div style="margin-top: {w}; margin: 1px">3</div>
<div style="{c ? 'margin-top: 5px' : ''}; margin: 1px">4</div>
<!-- Static values keep the order: fix -->
<div style:margin-top="5px" style:margin="1px">5</div>
