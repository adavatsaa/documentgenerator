import readline from 'readline';
import dotenv from 'dotenv';
dotenv.config();
import { askHuggingFaceAboutReleaseNotes } from './aiEnhancer.js';
import fs from 'fs-extra';
import path from 'path';
import { DocumentHandler } from './documentHandler.js';

// Helper: Load release notes from a file or use a string
async function loadReleaseNotes(source) {
  if (!source) throw new Error('Please provide a path to a release notes file or a string.');
  if (await fs.pathExists(source)) {
    if (source.endsWith('.docx')) {
      // Use DocumentHandler to extract text from .docx
      const handler = new DocumentHandler();
      return await handler.readExistingDocument(source);
    } else {
      return await fs.readFile(source, 'utf8');
    }
  }
  return source; // fallback: treat as direct string
}

async function main() {
  const source = process.argv[2];
  if (!source) {
    console.error('Usage: node src/aiChatCli.js <release-notes-file-or-string>');
    process.exit(1);
  }
  const releaseNotes = await loadReleaseNotes(source);
  console.log('Extracted release notes:', releaseNotes);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  console.log('💬 Ask questions about your release notes! (type "exit" or press Enter to quit)');

  async function askLoop() {
    rl.question('\nYour question: ', async (question) => {
      if (!question.trim() || question.trim().toLowerCase() === 'exit') {
        rl.close();
        return;
      }
      try {
        const answer = await askHuggingFaceAboutReleaseNotes(question, releaseNotes);
        console.log('\n🤖 AI says:\n', answer);
      } catch (err) {
        console.error('Error:', err.message);
      }
      askLoop();
    });
  }
  askLoop();
}

main(); 