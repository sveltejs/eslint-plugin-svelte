<script>
	import Comp from './Comp.svelte';
	let a = 1;
</script>

<!-- prettier-ignore -->
<Comp a={/** @type {any} */ (a)} />
<!-- prettier-ignore -->
<div a={/* note */ (a)}></div>
<!-- prettier-ignore -->
<div a={(/* note */ (a))}></div>
<!-- prettier-ignore -->
<div a={(a /* note */)}></div>
<!-- prettier-ignore -->
<div a="{/* note */ (a)}"></div>
<!-- prettier-ignore -->
<div a={
	// note
	(a)
}></div>
<!-- prettier-ignore -->
<div a={(a
	// note
)}></div>
