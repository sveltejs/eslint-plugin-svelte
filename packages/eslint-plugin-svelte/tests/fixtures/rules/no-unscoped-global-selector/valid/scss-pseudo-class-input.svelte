<div class="a"><p class="b">text</p></div>

<style lang="scss">
	:is(.a, :global(.x)) {
		&:hover {
			color: red;
		}
	}

	:where(.a, :global(.x)) {
		&:hover {
			color: red;
		}
	}
</style>
