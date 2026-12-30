<script>
	export let a = true;
	export let b = true;
</script>

<!-- prettier-ignore -->
<div style={(a && b) ? 'color: red' : ''}>1</div>
<!-- prettier-ignore -->
<div style="width: 4px; {(a && b) ? '' : ('color: red')}">2</div>
<!-- prettier-ignore -->
<div style={(a ? ('color: red') : (''))}>3</div>
<!-- prettier-ignore -->
<div style={a /* a */ ? /* b */ 'color: red' /* c */ : /* d */ ''}>4</div>
