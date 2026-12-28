import { runCommand } from './commands.ts';
import { serve } from './serve.ts';

const [command = 'serve', ...args] = process.argv.slice(2);

try {
  if (command === 'serve') await serve();
  else process.exitCode = await runCommand(command, args);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
