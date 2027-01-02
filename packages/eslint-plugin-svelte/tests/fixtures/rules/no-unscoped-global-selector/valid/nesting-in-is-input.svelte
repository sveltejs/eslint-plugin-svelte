<div class="a"><p class="b">text</p></div>

<style>
	.a {
		:is(&, .b) :global(.x) {
			color: red;
		}

		:global(.x) & {
			color: red;
		}
	}
</style>
