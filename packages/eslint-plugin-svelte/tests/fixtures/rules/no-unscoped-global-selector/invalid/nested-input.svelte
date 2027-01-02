<div class="a"><p class="b">text</p></div>

<style>
	:global(.x) {
		color: red;

		&:hover {
			color: blue;
		}

		&.a {
			color: blue;
		}
	}

	.a,
	:global(.x) {
		:global(.y) {
			color: red;
		}
	}
</style>
