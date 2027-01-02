import fs from 'fs';
import path from 'path';
import { createCache } from './cache.js';

const isRunOnBrowser = !fs.readFileSync;
/** The package path found from each directory, or null if there is none. */
const nodeModuleCache = createCache<string | null>();

/**
 * Find package directory in node_modules
 */
function findPackageInNodeModules(dir: string, packageName: string): string | null {
	const packagePath = path.join(dir, 'node_modules', packageName);

	try {
		// Most directories have no `node_modules`, and creating an error for each of them is slow.
		if (fs.statSync(packagePath, { throwIfNoEntry: false })?.isDirectory()) {
			return packagePath;
		}
	} catch {
		// ignore if directory not found
	}

	return null;
}

/**
 * Get first found package path from node_modules
 */
export function getNodeModule(packageName: string, startPath = 'a.js'): string | null {
	if (isRunOnBrowser) return null;

	return getNodeModuleFromDir(packageName, path.dirname(path.resolve(startPath)));
}

/**
 * The result is cached for each directory, because the files of a project share most of them.
 */
function getNodeModuleFromDir(packageName: string, dir: string): string | null {
	const cacheKey = `${dir}:${packageName}`;
	const cached = nodeModuleCache.get(cacheKey);
	if (cached !== undefined) {
		return cached;
	}

	const parentDir = path.dirname(dir);
	const packagePath =
		findPackageInNodeModules(dir, packageName) ??
		(parentDir === dir ? null : getNodeModuleFromDir(packageName, parentDir));
	nodeModuleCache.set(cacheKey, packagePath);
	return packagePath;
}
