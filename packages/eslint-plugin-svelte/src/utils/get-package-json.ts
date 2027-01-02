/**
 * refer: https://github.com/mysticatea/eslint-plugin-node/blob/f45c6149be7235c0f7422d1179c25726afeecd83/lib/util/get-package-json.js
 */

import fs from 'fs';
import path from 'path';
import { createCache } from './cache.js';

type PackageJson = {
	name?: unknown;
	dependencies?: { [key in string]?: unknown };
	devDependencies?: { [key in string]?: unknown };
	filePath: string;
};

const isRunOnBrowser = !fs.readFileSync;
/** The `package.json` files of each directory and its ancestors, the nearest first. */
const packageJsonsCache = createCache<readonly PackageJson[]>();

/**
 * Reads the `package.json` data in a given path.
 *
 * Don't cache the data.
 *
 * @param dir The path to a directory to read.
 * @returns The read `package.json` data, or null.
 */
function readPackageJson(dir: string): PackageJson | null {
	if (isRunOnBrowser) return null;
	const filePath = path.join(dir, 'package.json');
	try {
		const text = fs.readFileSync(filePath, 'utf8');
		const data = JSON.parse(text);

		if (typeof data === 'object' && data !== null) {
			data.filePath = filePath;
			return data;
		}
	} catch {
		// do nothing.
	}

	return null;
}

/**
 * Gets the `package.json` data of the directory of the given file and its ancestors, the nearest first.
 * The data is cached for each directory, because the files of a project share most of them.
 * @param startPath A file path to lookup.
 * @returns The found `package.json` data.
 *      The objects have additional property `filePath`.
 */
export function getPackageJsons(startPath = 'a.js'): readonly PackageJson[] {
	if (isRunOnBrowser) return [];

	return getPackageJsonsFromDir(path.dirname(path.resolve(startPath)));
}

function getPackageJsonsFromDir(dir: string): readonly PackageJson[] {
	const cached = packageJsonsCache.get(dir);
	if (cached) {
		return cached;
	}

	const parentDir = path.dirname(dir);
	const ancestors = parentDir === dir ? [] : getPackageJsonsFromDir(parentDir);
	const data = readPackageJson(dir);
	const packageJsons = data ? [data, ...ancestors] : ancestors;
	packageJsonsCache.set(dir, packageJsons);
	return packageJsons;
}
