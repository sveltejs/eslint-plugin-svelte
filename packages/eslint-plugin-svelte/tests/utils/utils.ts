import fs from 'fs';
import path from 'path';
import type { RuleTester } from 'eslint';
import type { Linter as LinterType } from 'eslint';
import plugin from '../../src/index.js';
import { applyFixes } from './source-code-fixer.js';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import semver from 'semver';
import { writeAndFormat } from '../../tools/lib/write.js';
import { Linter } from 'eslint';
import * as svelteParser from 'svelte-eslint-parser';
import * as typescriptParser from '@typescript-eslint/parser';
import Module from 'module';
import globals from 'globals';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(new URL(import.meta.url)));
const require = Module.createRequire(import.meta.url);

/**
 * Prevents leading spaces in a multiline template literal from appearing in the resulting string
 */
export function unIndent(strings: readonly string[]): string {
	const templateValue = strings[0];
	const lines = templateValue.split('\n');
	const minLineIndent = getMinIndent(lines);

	return lines.map((line) => line.slice(minLineIndent)).join('\n');
}

/**
 * for `code` and `output`
 */
export function unIndentCodeAndOutput([code]: readonly string[]): (args: readonly string[]) => {
	code: string;
	output: string;
} {
	const codeLines = code.split('\n');
	const codeMinLineIndent = getMinIndent(codeLines);

	return ([output]: readonly string[]) => {
		const outputLines = output.split('\n');
		const minLineIndent = Math.min(getMinIndent(outputLines), codeMinLineIndent);

		return {
			code: codeLines.map((line) => line.slice(minLineIndent)).join('\n'),
			output: outputLines.map((line) => line.slice(minLineIndent)).join('\n')
		};
	};
}

/**
 * Get number of minimum indent
 */
function getMinIndent(lines: string[]) {
	const lineIndents = lines
		.filter((line) => line.trim())
		.map((line) => / */u.exec(line)![0].length);
	return Math.min(...lineIndents);
}

export const FIXTURES_ROOT = path.resolve(__dirname, `../fixtures/`);
export const RULES_PROJECT = path.resolve(FIXTURES_ROOT, './rules/tsconfig.json');

/**
 * Get the rule fixtures root directory
 */
export function getRuleFixturesRoot(ruleName: string): string {
	return path.resolve(FIXTURES_ROOT, `./rules/${ruleName}`);
}

function fileNameSuffix(fileName: string): string {
	return fileName.match(/\.svelte\.(?:j|t)s$/u)
		? fileName.slice(fileName.length - 10)
		: path.extname(fileName);
}

function isSvelteFile(fileName: string): boolean {
	return Boolean(fileName.match(/\.svelte(?:\.(?:j|t)s)?$/u));
}

/**
 * Load test cases
 */
export function loadTestCases(
	ruleName: string,
	options?: {
		additionals?: {
			valid?: (RuleTester.ValidTestCase | string)[];
			invalid?: RuleTester.InvalidTestCase[];
		};
		filter?: (file: string) => boolean;
	}
): {
	valid: RuleTester.ValidTestCase[];
	invalid: RuleTester.InvalidTestCase[];
} {
	const rootDir = getRuleFixturesRoot(ruleName);
	const validFixtureRoot = path.resolve(rootDir, `./valid/`);
	const invalidFixtureRoot = path.resolve(rootDir, `./invalid/`);

	const fileNameFilter = options?.filter ?? (() => true);

	function filter(inputFile: string) {
		if (!fileNameFilter(inputFile)) {
			return false;
		}
		const requirements = getRequirements(inputFile);
		if (
			Object.entries(requirements).some(([pkgName, pkgVersion]) => {
				if (pkgName === 'FIXME') return false; // Comments
				const pkg =
					pkgName === 'node' ? { version: process.version } : require(`${pkgName}/package.json`);
				return !semver.satisfies(pkg.version, pkgVersion);
			})
		) {
			return false;
		}
		return true;
	}

	const valid = listupInput(validFixtureRoot)
		.filter(filter)
		.map((inputFile) => getConfig(ruleName, inputFile));

	const fixable = plugin.rules[ruleName].meta?.fixable != null;

	const invalid = listupInput(invalidFixtureRoot)
		.filter(filter)
		.map((inputFile) => {
			const config = getConfig(ruleName, inputFile);
			const errorFile = inputFile.replace(/(input|\+.+)(?:\.[a-z]+)+$/u, 'errors.yaml');
			const outputSuffix = fileNameSuffix(inputFile);
			const outputFile = inputFile.replace(
				/(input|\+.+)(?:\.[a-z]+)+$/u,
				`output.${outputSuffix.slice(1)}`
			);

			if (!fs.existsSync(errorFile)) {
				writeFixtures(ruleName, inputFile, outputFile);
			} else if (
				// eslint-disable-next-line no-process-env -- tool
				process.env.UPDATE_FIXTURES
			) {
				writeFixtures(ruleName, inputFile, outputFile, { force: true });
			}
			const errors = fs.readFileSync(errorFile, 'utf8');
			config.errors = parseYaml(errors);
			for (const error of config.errors) {
				if (error.suggestions) {
					error.suggestions = error.suggestions?.map((s: any) => ({
						output: s.output,
						desc: s.desc
					}));
				}
			}
			if (fixable) {
				let output;
				try {
					output = fs.readFileSync(outputFile, 'utf8');
				} catch (_e) {
					writeFixtures(ruleName, inputFile, outputFile);
					output = fs.readFileSync(outputFile, 'utf8');
				}
				config.output = output === config.code ? null : output;
			}

			return config;
		});

	if (options?.additionals) {
		if (options.additionals.valid) {
			valid.push(...options.additionals.valid);
		}
		if (options.additionals.invalid) {
			invalid.push(...options.additionals.invalid);
		}
	}
	for (const test of valid) {
		if (!test.code) {
			throw new Error(`Empty code: ${test.filename}`);
		}
	}
	for (const test of invalid) {
		if (!test.code) {
			throw new Error(`Empty code: ${test.filename}`);
		}
	}

	// `node:test` ignores `only` without the `--test-only` flag, so focus the cases here.
	if ([...valid, ...invalid].some((test) => test.only)) {
		return {
			valid: takeFocused(valid),
			invalid: takeFocused(invalid)
		};
	}

	return {
		valid,
		invalid
	};
}

/**
 * Get the cases marked with `only`, without the mark
 */
function takeFocused<T extends RuleTester.ValidTestCase>(cases: T[]): T[] {
	return cases.filter((test) => test.only).map((test) => ({ ...test, only: false }));
}

function listupInput(rootDir: string) {
	return [...itrListupInput(rootDir)];
}

function* itrListupInput(rootDir: string): IterableIterator<string> {
	for (const filename of fs.readdirSync(rootDir)) {
		if (filename.startsWith('_')) {
			// ignore
			continue;
		}
		const abs = path.join(rootDir, filename);
		const baseName = path.basename(filename);
		const baseFileName = baseName.slice(0, baseName.length - fileNameSuffix(baseName).length);
		if (baseFileName.endsWith('input') || baseFileName.startsWith('+')) {
			yield abs;
		} else if (fs.statSync(abs).isDirectory()) {
			yield* itrListupInput(abs);
		}
	}
}

// Necessary because of this:
// https://github.com/eslint/eslint/issues/14936#issuecomment-906746754
function applySuggestion(code: string, suggestion: LinterType.LintSuggestion) {
	const { fix } = suggestion;

	return `${code.slice(0, fix.range[0])}${fix.text}${code.slice(fix.range[1])}`;
}

function writeFixtures(
	ruleName: string,
	inputFile: string,
	outputFile: string,
	{ force }: { force?: boolean } = {}
) {
	const linter = new Linter();
	const errorFile = inputFile.replace(/(input|\+.+)(?:\.[a-z]+)+$/u, 'errors.yaml');

	const config = getConfig(ruleName, inputFile);

	const parser = isSvelteFile(inputFile)
		? svelteParser
		: path.extname(inputFile) === '.ts'
			? typescriptParser
			: undefined;
	const { code, filename, options, only, ...verifyConfig } = config;
	const resolvedParser = verifyConfig.languageOptions?.parser ?? parser;
	const result = linter.verify(
		code,
		{
			files: ['**'],
			...verifyConfig,
			plugins: {
				svelte: plugin
			},
			rules: {
				[`svelte/${ruleName}`]: ['error', ...(options || [])]
			},
			languageOptions: {
				globals: globals.browser,
				ecmaVersion: 'latest',
				sourceType: 'module',
				...verifyConfig?.languageOptions,
				parserOptions: {
					project: RULES_PROJECT,
					parser: {
						ts: '@typescript-eslint/parser',
						js: 'espree'
					},
					...verifyConfig.languageOptions?.parserOptions
				},
				...(resolvedParser
					? {
							parser: resolvedParser
						}
					: {})
			}
		},
		filename
	);

	if (force || !fs.existsSync(errorFile)) {
		void writeAndFormat(
			errorFile,
			`${stringifyYaml(
				result.map((m) => ({
					message: m.message,
					line: m.line,
					column: m.column,
					suggestions: m.suggestions
						? m.suggestions.map((s) => ({
								desc: s.desc,
								messageId: s.messageId,
								// Need to have this be the *fixed* output, not just the fix content or anything
								output: applySuggestion(config.code, s)
							}))
						: null
				}))
			)}`
		);
	}

	if (force || !fs.existsSync(outputFile)) {
		const output = applyFixes(config.code, result).output;

		if (plugin.rules[ruleName].meta?.fixable != null) {
			fs.writeFileSync(outputFile, output, 'utf8');
		}
	}
}

function getConfig(ruleName: string, inputFile: string) {
	// Resolve from the fixture root so parent directory names cannot affect the label.
	const filename = path.join(ruleName, path.relative(getRuleFixturesRoot(ruleName), inputFile));
	const code = fs.readFileSync(inputFile, 'utf8');
	let config;
	let configFile = [
		inputFile.replace(/(input|\+.+)(?:\.[a-z]+)+$/u, 'config.json'),
		path.join(path.dirname(inputFile), '_config.json'),
		inputFile.replace(/(input|\+.+)(?:\.[a-z]+)+$/u, 'config.js'),
		path.join(path.dirname(inputFile), '_config.js'),
		inputFile.replace(/(input|\+.+)(?:\.[a-z]+)+$/u, 'config.cjs'),
		path.join(path.dirname(inputFile), '_config.cjs')
	].find((f) => fs.existsSync(f));
	if (configFile) {
		config =
			configFile.endsWith('.js') || configFile.endsWith('.cjs')
				? require(configFile)
				: JSON.parse(fs.readFileSync(configFile, 'utf8'));
	}
	const parser = isSvelteFile(filename)
		? svelteParser
		: path.extname(inputFile) === '.ts'
			? typescriptParser
			: undefined;

	const resolvedParser = config?.languageOptions?.parser
		? require(config.languageOptions.parser)
		: parser;
	return Object.assign(
		{
			...config,
			languageOptions: {
				globals: globals.browser,
				ecmaVersion: 'latest',
				sourceType: 'module',
				...config?.languageOptions,
				parserOptions: {
					project: RULES_PROJECT,
					parser: {
						ts: '@typescript-eslint/parser',
						js: 'espree'
					},
					extraFileExtensions: ['.svelte'],
					...config?.languageOptions?.parserOptions
				},
				...(resolvedParser
					? {
							parser: resolvedParser
						}
					: {})
			}
		},
		{ code, filename: inputFile, name: config?.name ?? filename }
	);
}

function getRequirements(inputFile: string): Record<string, string> {
	let requirementsFile: string = inputFile.replace(
		/(input|\+.+)(?:\.[a-z]+)+$/u,
		'requirements.json'
	);
	if (!fs.existsSync(requirementsFile)) {
		requirementsFile = path.join(path.dirname(inputFile), '_requirements.json');
	}
	if (fs.existsSync(requirementsFile)) {
		return JSON.parse(fs.readFileSync(requirementsFile, 'utf8'));
	}
	return {};
}
