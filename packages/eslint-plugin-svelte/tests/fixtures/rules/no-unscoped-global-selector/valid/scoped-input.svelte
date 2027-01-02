<div class="a"><p class="b">text</p></div>

<style>
	.a :global(.x) {
		color: red;
	}

	:global(.dark) .a {
		color: red;
	}

	.a:global(.x) {
		color: red;
	}

	.a > :global(*) {
		color: red;
	}
</style>
