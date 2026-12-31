<div class="a">a</div>
<div class="b">b</div>

<!-- A selector that can't be parsed may use any class, so nothing is reported. -->
<style>
	.a <!-- x --> .b {
		color: red;
	}
</style>
