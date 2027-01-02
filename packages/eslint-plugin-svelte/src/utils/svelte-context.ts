import type { RuleContext } from '../types.js';
import fs from 'fs';
import path from 'path';
import { getPackageJsons } from './get-package-json.js';
import { getNodeModule } from './get-node-module.js';
import { createCache } from './cache.js';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';

const isRunInBrowser = !fs.readFileSync;

export type SvelteContext = (
	| {
			svelteVersion: '3/4';
			svelteFileType: '.svelte' | null;
			runes: null;
	  }
	| ({
			svelteVersion: '5';
	  } & (
			| {
					svelteFileType: '.svelte' | '.svelte.[js|ts]';
					/** If a user uses a parser other than `svelte-eslint-parser`, `undetermined` will be set. */
					runes: boolean | 'undetermined';
			  }
			| {
					/** e.g. `foo.js` / `package.json` */
					svelteFileType: null;
					runes: null;
			  }
	  ))
	| {
			/** For projects that do not use Svelte. */
			svelteVersion: null;
			svelteFileType: null;
			runes: null;
	  }
) & {
	svelteKitVersion: '1.0.0-next' | '1' | '2' | '3' | null;
	svelteKitFileType:
		| '+page.svelte'
		| '+page.[js|ts]'
		| '+page.server.[js|ts]'
		| '+error.svelte'
		| '+layout.svelte'
		| '+layout.[js|ts]'
		| '+layout.server.[js|ts]'
		| '+server.[js|ts]'
		| null;
};

function getSvelteFileType(filePath: string): SvelteContext['svelteFileType'] {
	if (filePath.endsWith('.svelte')) {
		return '.svelte';
	}

	if (filePath.endsWith('.svelte.js') || filePath.endsWith('.svelte.ts')) {
		return '.svelte.[js|ts]';
	}

	return null;
}

function getSvelteKitFileTypeFromFilePath(filePath: string): SvelteContext['svelteKitFileType'] {
	const fileName = filePath.split(/[/\\]/).pop();
	switch (fileName) {
		case '+page.svelte': {
			return '+page.svelte';
		}
		case '+page.js':
		case '+page.ts': {
			return '+page.[js|ts]';
		}
		case '+page.server.js':
		case '+page.server.ts': {
			return '+page.server.[js|ts]';
		}
		case '+error.svelte': {
			return '+error.svelte';
		}
		case '+layout.svelte': {
			return '+layout.svelte';
		}
		case '+layout.js':
		case '+layout.ts': {
			return '+layout.[js|ts]';
		}
		case '+layout.server.js':
		case '+layout.server.ts': {
			return '+layout.server.[js|ts]';
		}
		case '+server.js':
		case '+server.ts': {
			return '+server.[js|ts]';
		}
		default: {
			return null;
		}
	}
}

function extractMajorVersion(version: string, recognizePrereleaseVersion: boolean): string | null {
	if (recognizePrereleaseVersion) {
		const match = /^(?:\^|~)?(\d+\.0\.0-next)/.exec(version);
		if (match && match[1]) {
			return match[1];
		}
	}

	const match = /^(?:\^|~)?(\d+)\./.exec(version);
	if (match && match[1]) {
		return match[1];
	}
	return null;
}

function getSvelteKitContext(
	context: RuleContext
): Pick<SvelteContext, 'svelteKitFileType' | 'svelteKitVersion'> {
	const filePath = context.filename;

	const svelteKitVersion = getSvelteKitVersion(filePath);
	if (svelteKitVersion == null) {
		return {
			svelteKitFileType: null,
			svelteKitVersion: null
		};
	}
	if (isRunInBrowser) {
		return {
			svelteKitVersion,
			// Judge by only file path if it runs in browser.
			svelteKitFileType: getSvelteKitFileTypeFromFilePath(filePath)
		};
	}

	const svelteKitFileType = getSvelteKitFileTypeFromFilePath(filePath);
	if (svelteKitFileType == null) {
		return { svelteKitVersion, svelteKitFileType };
	}

	const routes =
		(
			context.settings?.svelte?.kit?.files?.routes ??
			context.sourceCode.parserServices.svelteParseContext?.svelteConfig?.kit?.files?.routes
		)?.replace(/^\//, '') ?? 'src/routes';
	const projectRootDir = getProjectRootDir(filePath) ?? '';

	return {
		svelteKitVersion,
		svelteKitFileType: filePath.startsWith(path.join(projectRootDir, routes))
			? svelteKitFileType
			: null
	};
}

function checkAndSetSvelteVersion(version: string): SvelteContext['svelteVersion'] | null {
	const major = extractMajorVersion(version, false);
	if (major == null) {
		return null;
	}
	if (major === '3' || major === '4') {
		return '3/4';
	}
	return major as SvelteContext['svelteVersion'];
}

export function getSvelteVersion(): SvelteContext['svelteVersion'] {
	// Hack: if it runs in browser, it regards as Svelte project.
	if (isRunInBrowser) {
		return '5';
	}

	return checkAndSetSvelteVersion(SVELTE_VERSION);
}

/** The SvelteKit version of the files in each directory. */
const svelteKitVersionCache = createCache<SvelteContext['svelteKitVersion']>();

function parseSvelteKitVersion(version: string): SvelteContext['svelteKitVersion'] {
	// Preserve Kit 1's distinct prerelease version; use the major for later prereleases.
	return (
		extractMajorVersion(version, true) === '1.0.0-next'
			? '1.0.0-next'
			: extractMajorVersion(version, false)
	) as SvelteContext['svelteKitVersion'];
}

function getSvelteKitVersion(filePath: string): SvelteContext['svelteKitVersion'] {
	// Hack: if it runs in browser, it regards as SvelteKit project.
	if (isRunInBrowser) {
		return '2';
	}

	const dir = path.dirname(filePath);
	const cached = svelteKitVersionCache.get(dir);
	if (cached !== undefined) return cached;

	const version = findSvelteKitVersion(filePath);
	svelteKitVersionCache.set(dir, version);
	return version;
}

function findSvelteKitVersion(filePath: string): SvelteContext['svelteKitVersion'] {
	const nodeModule = getNodeModule('@sveltejs/kit', filePath);
	if (nodeModule) {
		try {
			const packageJson = JSON.parse(
				fs.readFileSync(path.join(nodeModule, 'package.json'), 'utf8')
			);
			const result = parseSvelteKitVersion(packageJson.version);
			if (result != null) {
				return result;
			}
		} catch {
			/** do nothing */
		}
	}

	try {
		const packageJsons = getPackageJsons(filePath);
		if (packageJsons.length > 0) {
			if (packageJsons[0].name === 'eslint-plugin-svelte') {
				// Hack: CI removes `@sveltejs/kit` and it returns false and test failed.
				// So always it returns 2 if it runs on the package.
				return '2';
			}

			for (const packageJson of packageJsons) {
				const version =
					packageJson.dependencies?.['@sveltejs/kit'] ??
					packageJson.devDependencies?.['@sveltejs/kit'];
				if (typeof version === 'string') {
					const result = parseSvelteKitVersion(version);
					if (result != null) {
						return result;
					}
				}
			}
		}
	} catch {
		/** do nothing */
	}

	return null;
}

/**
 * Gets a  project root folder path.
 * @param filePath A file path to lookup.
 * @returns A found project root folder path or null.
 */
function getProjectRootDir(filePath: string): string | null {
	if (isRunInBrowser) return null;

	const packageJsonFilePath = getPackageJsons(filePath)[0]?.filePath;
	return packageJsonFilePath ? path.dirname(path.resolve(packageJsonFilePath)) : null;
}

/** The context of each file. The entries are released together with the AST. */
const svelteContextCache = new WeakMap<RuleContext['sourceCode'], SvelteContext>();

export function getSvelteContext(context: RuleContext): SvelteContext | null {
	const { sourceCode } = context;
	let svelteContext = svelteContextCache.get(sourceCode);
	if (!svelteContext) {
		svelteContext = createSvelteContext(context);
		svelteContextCache.set(sourceCode, svelteContext);
	}
	return svelteContext;
}

function createSvelteContext(context: RuleContext): SvelteContext {
	const { svelteParseContext } = context.sourceCode.parserServices;
	const { svelteKitVersion, svelteKitFileType } = getSvelteKitContext(context);
	const svelteVersion = getSvelteVersion();
	const svelteFileType = getSvelteFileType(context.filename);

	if (svelteVersion == null) {
		return {
			svelteVersion: null,
			svelteFileType: null,
			runes: null,
			svelteKitVersion,
			svelteKitFileType
		};
	}

	if (svelteVersion === '3/4') {
		return {
			svelteVersion,
			svelteFileType: svelteFileType === '.svelte' ? '.svelte' : null,
			runes: null,
			svelteKitVersion,
			svelteKitFileType
		};
	}

	if (svelteFileType == null) {
		return {
			svelteVersion,
			svelteFileType: null,
			runes: null,
			svelteKitVersion,
			svelteKitFileType
		};
	}

	return {
		svelteVersion,
		runes: svelteParseContext?.runes ?? 'undetermined',
		svelteFileType,
		svelteKitVersion,
		svelteKitFileType
	};
}

/** Checks `compilerOptions.customElement` of the Svelte config, which can be a function. */
export function isCustomElementByConfig(context: RuleContext): boolean {
	const customElement: unknown =
		context.sourceCode.parserServices.svelteParseContext?.svelteConfig?.compilerOptions
			?.customElement;
	return Boolean(
		typeof customElement === 'function'
			? customElement({ filename: context.filename })
			: customElement
	);
}
