<div class="a"><p class="b">text</p></div>

<style>
	.a {
		:is(&, :global(.x)) {
			color: red;
		}

		:global(.x):not(&) {
			color: red;
		}
	}
</style>
