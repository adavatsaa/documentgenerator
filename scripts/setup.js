import fs from 'fs-extra';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import chalk from 'chalk';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = join(__dirname, '..');

async function setup() {
    console.log(chalk.blue('Setting up AI Document Manager...'));

    // Create necessary directories
    const directories = [
        'src',
        'src/templates',
        'output',
        'scripts'
    ];

    for (const dir of directories) {
        const dirPath = join(rootDir, dir);
        await fs.ensureDir(dirPath);
        console.log(chalk.green(`Created directory: ${dir}`));
    }

    // Create .env file if it doesn't exist
    const envTemplatePath = join(rootDir, '.env.template');
    const envPath = join(rootDir, '.env');

    if (!fs.existsSync(envPath)) {
        await fs.copy(envTemplatePath, envPath);
        console.log(chalk.green('Created .env file from template'));
    }

    console.log(chalk.blue('\nSetup complete! Next steps:'));
    console.log(chalk.yellow('1. Edit .env file with your credentials'));
    console.log(chalk.yellow('2. Run "npm start" to start the application'));
}

setup().catch(error => {
    console.error(chalk.red('Setup failed:'), error);
    process.exit(1);
}); 