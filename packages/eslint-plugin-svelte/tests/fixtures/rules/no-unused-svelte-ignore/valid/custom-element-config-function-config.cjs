module.exports = {
	languageOptions: {
		parserOptions: {
			svelteConfig: {
				compilerOptions: {
					// Must be called with the real filename.
					customElement: ({ filename }) =>
						filename.endsWith('custom-element-config-function-input.svelte')
				}
			}
		}
	}
};
