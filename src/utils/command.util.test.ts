import { parseAwsCommand, splitCommand } from './command.util';

describe('splitCommand', () => {
	test.each([
		['aws s3 ls', ['aws', 's3', 'ls']],
		['  aws\ts3   ls \n', ['aws', 's3', 'ls']],
		[
			`aws ec2 describe-instances --query 'Reservations[*].Instances[?State.Name==\`running\`]|[0]'`,
			[
				'aws',
				'ec2',
				'describe-instances',
				'--query',
				'Reservations[*].Instances[?State.Name==`running`]|[0]',
			],
		],
		['aws x --a "it\'s \\"b\\" \\n"', ['aws', 'x', '--a', 'it\'s "b" \\n']],
		[
			'aws x --empty "" --b=\'c d\'e',
			['aws', 'x', '--empty', '', '--b=c de'],
		],
		['aws s3 \\\n  ls a\\ b', ['aws', 's3', 'ls', 'a b']],
		[
			'aws x "$(id)" \'$(id)\' $HOME',
			['aws', 'x', '$(id)', '$(id)', '$HOME'],
		],
	])('splits %j', (command, expected) => {
		expect(splitCommand(command)).toEqual(expected);
	});

	test.each([
		'aws s3 ls | cat',
		'aws s3 ls; id',
		'aws s3 ls && id',
		'aws s3 ls & id',
		'aws s3 ls > out',
		'aws s3 ls < in',
		'aws s3 ls `id`',
		'aws s3 ls $(id)',
		'aws s3 ls\nid',
	])('refuses the shell operator in %j', (command) => {
		expect(() => splitCommand(command)).toThrow('without a shell');
	});

	test.each(["aws 'open", 'aws "open', 'aws end\\', 'aws a\0b'])(
		'refuses the broken command %j',
		(command) => {
			expect(() => splitCommand(command)).toThrow();
		},
	);
});

describe('parseAwsCommand', () => {
	test('returns the arguments after aws', () => {
		expect(parseAwsCommand('aws sts get-caller-identity')).toEqual([
			'sts',
			'get-caller-identity',
		]);
		expect(parseAwsCommand('aws configure get region')).toHaveLength(3);
	});

	test.each(['id', '/tmp/aws s3 ls', 'env aws s3 ls', 'A=1 aws s3 ls', '""'])(
		'refuses a program other than aws: %j',
		(command) => {
			expect(() => parseAwsCommand(command)).toThrow('start with "aws"');
		},
	);

	test.each([
		'aws configure',
		'aws configure set credential_process x --profile p',
		'aws --profile p configure set region x',
		'aws configure --profile p set region x',
		'aws "configure" import --csv file://x',
	])('refuses to change the configuration: %j', (command) => {
		expect(() => parseAwsCommand(command)).toThrow('configuration');
	});
});
