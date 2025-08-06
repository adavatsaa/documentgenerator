# AI Document Manager

An AI-powered document management system that automates the creation of release notes by fetching data from JIRA and using OpenAI to generate content.

## Features

- Interactive CLI interface
- JIRA integration for fetching sprint data
- AI-powered content generation using OpenAI
- Professional Word document creation
- Document management and viewing
- Template-based document generation

## Prerequisites

- Node.js 18.x or higher
- npm 9.x or higher
- JIRA account with API access
- OpenAI API key

## Installation

### Windows

1. Clone the repository:
```bash
git clone <repository-url>
cd ai-document-manager
```

2. Install dependencies:
```bash
npm install
```

3. Run the setup script:
```bash
npm run setup
```

4. Configure environment variables:
```bash
# Copy the template file
copy .env.template .env

# Edit .env with your credentials
notepad .env
```

### macOS/Linux

1. Clone the repository:
```bash
git clone <repository-url>
cd ai-document-manager
```

2. Install dependencies:
```bash
npm install
```

3. Run the setup script:
```bash
npm run setup
```

4. Configure environment variables:
```bash
# Copy the template file
cp .env.template .env

# Edit .env with your credentials
nano .env
```

## Project Structure

```
.
├── src/
│   ├── main.js           # Main application code
│   ├── jiraConnector.js  # JIRA API integration
│   ├── documentHandler.js # Word document generation
│   └── templates/        # Document templates
├── output/              # Generated documents
├── scripts/            # Utility scripts
├── package.json        # Project configuration
├── .env.template      # Template for environment variables
└── README.md          # This file
```

## Configuration

Edit the `.env` file with your credentials:

```env
# JIRA Configuration
JIRA_API_TOKEN=ATATT3xFfGF04Np1ERhSa1YeBr8bGKbeIdW6p0zkcMhSYtzv3RsvsEvoHtWCBQtD4sMZ2tIENKZeNNpn7L0H2-McWZ40MLMrDS0dYuXyyyE8hxRlFqaBzo68Ecehojf0qQ-GxQQ7I9IixymNC2mnJUY5-h7AEaP1xmbFzBtPorQ91wmXW1HRFOY=4BFA8B39
JIRA_EMAIL=vatsaada1@gmail.com
JIRA_BASE_URL=https://vatsaada1.atlassian.net

# OpenAI Configuration
OPENAI_API_KEY=your_openai_api_key

# Hugging Face Configuration
HUGGINGFACE_API_KEY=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

# Document Configuration
DEFAULT_TEMPLATE_PATH=src/templates/release_notes_template.docx
OUTPUT_DIRECTORY=output
```

## Usage

Start the application:
```bash
npm start
```

For development with auto-reload:
```bash
npm run dev
```

## Available Commands

- Generate Release Notes: Create new release notes from JIRA sprint data
- View Recent Documents: List all generated documents
- Configure Settings: Update JIRA, OpenAI, or document settings
- Exit: Close the application

## Development

The project uses ES modules and modern JavaScript features. Key dependencies:

- `docx`: Word document generation
- `axios`: HTTP client for JIRA API
- `openai`: OpenAI API integration
- `inquirer`: Interactive CLI
- `fs-extra`: Enhanced file system operations
- `mammoth`: Word document processing
- `chalk`: Terminal styling

## License

MIT 

function structureContentFromTickets(jiraTickets) {
  return {
    newFeatures: jiraTickets.filter(t => t.type === 'New Feature').map(t => `${t.summary} (${t.key})`),
    bugFixes: jiraTickets.filter(t => t.type === 'Bug').map(t => `${t.summary} (${t.key})`),
    improvements: jiraTickets.filter(t => t.type === 'Improvement').map(t => `${t.summary} (${t.key})`),
    knownIssues: jiraTickets.filter(t => t.type === 'Known Issue').map(t => `${t.summary} (${t.key})`),
    tickets: jiraTickets
  };
} 