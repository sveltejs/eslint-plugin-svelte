<script>
	export let a = true;
	export let b = true;
</script>

<!-- prettier-ignore -->
<div style:color={(a && b) ? 'red' : null}>1</div>
<!-- prettier-ignore -->
<div style:width="4px" style:color={(a && b) ? null : ('red')}>2</div>
<!-- prettier-ignore -->
<div style:color={a ? ('red') : (null)}>3</div>
<!-- prettier-ignore -->
<div style:color={a /* a */ ? /* b */ 'red' /* c */ : /* d */ null}>4</div>
