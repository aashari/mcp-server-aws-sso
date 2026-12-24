import { execFile as nodeExecFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFile = promisify(nodeExecFile);

/** `aws configure` subcommands that only read. The others can store a program for the CLI to run. */
const READ_ONLY_CONFIGURE = new Set([
	'get',
	'list',
	'list-profiles',
	'export-credentials',
]);

const ONE_COMMAND =
	'Only one AWS CLI command can run at a time, without a shell.';

/**
 * Split a command line into arguments, with the quoting rules of a POSIX shell and nothing else:
 * no variables, wildcards or command substitution. Unquoted shell operators are refused, because
 * passing them on as arguments would only produce a confusing AWS CLI error.
 */
export function splitCommand(command: string): string[] {
	const args: string[] = [];
	const text = command.trim();
	let current: string | null = null;
	let quote: '"' | "'" | null = null;

	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		const next = text[i + 1];

		if (char === '\0') {
			throw new Error('The command contains a null character.');
		}
		if (quote === "'") {
			if (char === "'") quote = null;
			else current += char;
		} else if (quote === '"') {
			if (char === '"') quote = null;
			else if (char === '\\' && next === '\n') i++;
			else if (char === '\\' && next && '"\\$`'.includes(next)) {
				current += next;
				i++;
			} else current += char;
		} else if (char === '\\') {
			if (next === undefined) {
				throw new Error('The command ends with a lone backslash.');
			}
			i++;
			if (next !== '\n') current = (current ?? '') + next;
		} else if (char === '"' || char === "'") {
			quote = char;
			current ??= '';
		} else if (
			'|&;<>`\n\r'.includes(char) ||
			(char === '$' && next === '(')
		) {
			throw new Error(
				`${ONE_COMMAND} Remove ${JSON.stringify(char)}, or quote it when it is part of a value. Use --query to filter the output.`,
			);
		} else if (char === ' ' || char === '\t') {
			if (current !== null) args.push(current);
			current = null;
		} else {
			current = (current ?? '') + char;
		}
	}

	if (quote) throw new Error('The command has a quote that is not closed.');
	if (current !== null) args.push(current);
	return args;
}

/** Arguments for the AWS CLI, without the leading `aws`. Throws for anything else. */
export function parseAwsCommand(command: string): string[] {
	const [program, ...args] = splitCommand(command);
	if (program !== 'aws') {
		throw new Error(`${ONE_COMMAND} The command must start with "aws".`);
	}
	args.forEach((arg, index) => {
		if (
			arg === 'configure' &&
			!READ_ONLY_CONFIGURE.has(args[index + 1] ?? '')
		) {
			throw new Error(
				'This tool does not change the AWS CLI configuration. Run "aws configure" in your own terminal.',
			);
		}
	});
	return args;
}

/** Start a program directly, never through a shell. */
export async function runProgram(
	file: string,
	args: string[],
	env: NodeJS.ProcessEnv,
): Promise<{ stdout: string; stderr: string }> {
	return execFile(file, args, { env, shell: false });
}
