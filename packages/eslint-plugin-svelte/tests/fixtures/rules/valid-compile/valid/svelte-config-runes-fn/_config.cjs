module.exports = {
	languageOptions: {
		parserOptions: {
			svelteConfig: {
				warningFilter: (warning) => warning.code !== 'legacy_mode_deprecated',
				compilerOptions: {
					// Must be called with the real filename.
					runes: ({ filename }) => (filename.includes('svelte-config-runes-fn') ? false : true)
				}
			}
		}
	}
};
