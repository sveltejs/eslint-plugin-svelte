<div class="a"><p class="b">text</p></div>

<style>
	.a {
		:global(.x) {
			color: red;
		}

		&:global(.x) {
			color: red;
		}
	}

	:global(.dark) {
		.a {
			color: red;
		}
	}

	@media (min-width: 100px) {
		.a :global(.x) {
			color: red;
		}
	}
</style>
