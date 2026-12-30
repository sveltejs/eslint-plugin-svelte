<div class="a">a</div>
<div class="b">b</div>
<div class="c">c</div>

<style lang="scss">
	.c {
		color: red;

		@media (min-width: 100px) {
			<!-- .a --> .b {
				color: red;
			}
		}
	}
</style>
