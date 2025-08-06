import inquirer from 'inquirer';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs-extra';
import { JiraConnector } from './jiraConnector.js';
import { DocumentHandler } from './documentHandler.js';
import path from 'path';
// import { generateEnhancedReleaseNotes } from './aiEnhancer.js';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Initialize JIRA connector
let jiraConnector;
try {
    jiraConnector = new JiraConnector();
} catch (error) {
    console.error('Failed to initialize JIRA connector:', error.message);
    process.exit(1);
}

// Initialize document handler
const documentHandler = new DocumentHandler();

// Define a mapping for user input to Jira fields for categorization
const JIRA_CATEGORY_MAPPING = {
    'issue type': 'type',
    'type': 'type',
    'types': 'type',
    'status': 'status',
    'statuses': 'status',
    'priority': 'priority',
    'prioritization': 'priority',
    'priorities': 'priority',
    'assignee': 'assignee',
    'labels': 'labels',
    'label': 'labels',
    'component': 'components',
    'components': 'components',
    'fix version': 'fixVersions',
    'fix versions': 'fixVersions',
    'fixversion': 'fixVersions',
    'fixversions': 'fixVersions',
    'story': 'type', // Map 'story' to 'type'
    'bug': 'type',   // Map 'bug' to 'type'
    'task': 'type'  // Map 'task' to 'type'
    // Add more mappings as needed
};

// Helper function to structure content for DocumentHandler (can be replaced by AI output)
function structureContentFromTickets(jiraTickets, categorizationFields) {
    const categorizedSections = {};
    jiraTickets.forEach(ticket => {
        const formattedSummary = `${ticket.summary} (${ticket.key})`;
        if (categorizationFields.length === 0) {
            const defaultCategory = 'All Issues';
            if (!categorizedSections[defaultCategory]) {
                categorizedSections[defaultCategory] = [];
            }
            categorizedSections[defaultCategory].push(formattedSummary);
            return;
        }
        categorizationFields.forEach(field => {
            let categoryValues = [];
            let fieldDisplayName = field.charAt(0).toUpperCase() + field.slice(1);
            switch (field) {
                case 'type':
                    switch (ticket.type) {
                        case 'Story': categoryValues.push('New Features'); break;
                        case 'Bug': categoryValues.push('Bug Fixes'); break;
                        case 'Task': categoryValues.push('Improvements'); break;
                        default: categoryValues.push('Other Issues (Type: ' + ticket.type + ')'); break;
                    }
                    break;
                case 'labels':
                    if (Array.isArray(ticket.labels) && ticket.labels.length > 0) {
                        categoryValues.push(...ticket.labels.map(label => `Label: ${label}`));
                    } else {
                        categoryValues.push('No Label');
                    }
                    break;
                case 'components':
                    if (Array.isArray(ticket.components) && ticket.components.length > 0) {
                        categoryValues.push(...ticket.components.map(component => `Component: ${component.name}`));
                    } else {
                        categoryValues.push('No Component');
                    }
                    break;
                case 'fixVersions':
                    if (Array.isArray(ticket.fixVersions) && ticket.fixVersions.length > 0) {
                        categoryValues.push(...ticket.fixVersions.map(version => `Fix Version: ${version.name}`));
                    } else {
                        categoryValues.push('No Fix Version');
                    }
                    break;
                case 'assignee':
                    if (ticket.assignee && ticket.assignee.displayName) {
                        categoryValues.push(`Assignee: ${ticket.assignee.displayName}`);
                    } else {
                        categoryValues.push('Unassigned');
                    }
                    break;
                case 'status':
                    if (ticket.status) {
                        categoryValues.push(`Status: ${ticket.status}`);
                    }
                    break;
                case 'priority':
                    if (ticket.priority) {
                        categoryValues.push(`Priority: ${ticket.priority}`);
                    }
                    break;
                default:
                    const value = ticket[field];
                    if (value) {
                        if (typeof value === 'object' && value !== null && value.name) {
                             categoryValues.push(`${fieldDisplayName}: ${value.name}`);
                        } else if (typeof value === 'string') {
                             categoryValues.push(`${fieldDisplayName}: ${value}`);
                        }
                    }
                    break;
            }
            categoryValues.forEach(categoryTitle => {
                if (!categorizedSections[categoryTitle]) {
                    categorizedSections[categoryTitle] = [];
                }
                categorizedSections[categoryTitle].push(formattedSummary);
            });
        });
    });
    const sectionsArray = Object.keys(categorizedSections).sort().map(title => ({
        title: title,
        content: categorizedSections[title].map(text => ({ type: 'bullet', text }))
    }));
    return {
        sections: sectionsArray,
        tickets: jiraTickets
    };
}

async function fetchJiraData(queryType, queryValue) {
    let jqlQuery;
    if (queryType === 'sprint') {
        jqlQuery = `sprint = "${queryValue}"`;
    } else if (queryType === 'project') {
        jqlQuery = `project = ${queryValue}`;
    } else if (queryType === 'jql') {
        jqlQuery = queryValue;
    } else {
        throw new Error(`Unknown query type: ${queryType}`);
    }
    if (!jiraConnector) throw new Error('JiraConnector not initialized');
    return await jiraConnector.getIssuesByJQL(jqlQuery);
}

async function generateReleaseNotes(jiraTickets, categorizationFields) {
    const structured = structureContentFromTickets(jiraTickets, categorizationFields);
    return structured;
}

async function createDocument(content, sprintId, useExistingDoc, existingDocPath, contentField) {
    try {
        let filePath;
        if (useExistingDoc && existingDocPath) {
             filePath = await documentHandler.createFromTemplate(existingDocPath, { sprintId, date: new Date().toLocaleDateString(), sections: content.sections, contentField }, join(process.env.OUTPUT_DIRECTORY || 'output', `release_notes_from_template_${sprintId}_${Date.now()}.docx`));
        } else {
             filePath = await documentHandler.createReleaseNotes(content, { sprintId, outputDir: process.env.OUTPUT_DIRECTORY, fileName: `release_notes_sprint_${sprintId}_${Date.now()}.docx`, contentField });
        }
        console.log(`✅ Document operation successful: ${filePath}`);
        return filePath;
    } catch (error) {
        console.error('Error creating document:', error.message);
        throw error;
    }
}

async function showMainMenu() {
    const answers = await inquirer.prompt([
        {
            type: 'list',
            name: 'action',
            message: 'What would you like to do?',
            choices: [
                'Generate JIRA Document',
                'View Recent Documents',
                'Configure Settings',
                'Review Document',
                'Exit'
            ]
        }
    ]);
    switch (answers.action) {
        case 'Generate JIRA Document':
            await handleGenerateJiraDocument();
            break;
        case 'View Recent Documents':
            await handleViewDocuments();
            break;
        case 'Configure Settings':
            await handleSettings();
            break;
        case 'Review Document':
            await handleDocumentReview();
            break;
        case 'Exit':
            console.log('Goodbye!');
            process.exit(0);
    }
    await showMainMenu();
}

async function handleReleaseNotesGeneration(allAnswers, categorizationFields) {
    console.log('\nGenerate Release Notes:');
    const useExistingDoc = allAnswers.docAction === 'Add to Existing Document (Template)';
    const existingDocPath = allAnswers.existingDocPath;
    const contentField = allAnswers.contentField; // Get the user's content field choice

    try {
        // Use the finalJqlQuery derived from all user inputs
        const jiraTickets = await fetchJiraData('jql', allAnswers.finalJqlQuery);
        // Format tickets to ensure all fields are present
        const formattedTickets = jiraConnector.formatIssuesForAI(jiraTickets);
        // Generate AI-enhanced release notes
        // const aiEnhancedNotes = await generateEnhancedReleaseNotes(formattedTickets);
        const structuredContent = await generateReleaseNotes(formattedTickets, categorizationFields);
        // structuredContent.aiEnhancedNotes = aiEnhancedNotes;

        console.log('DEBUG: Structured content for DocumentHandler:', JSON.stringify(structuredContent, null, 2));

        let docFilePath;
        if (useExistingDoc && existingDocPath) {
             const dataForTemplate = {
                 sprintId: allAnswers.queryValue, // This will be the sprint ID if chosen, or project key/JQL
                 date: new Date().toLocaleDateString(),
                 sections: structuredContent.sections
             };

             // Pass contentField to createDocument if it's used by the template logic
             docFilePath = await createDocument(dataForTemplate, allAnswers.queryValue, useExistingDoc, existingDocPath, contentField); // Pass contentField
        } else {
             const metadataForNewDoc = {
                 title: `Release Notes - Project ${allAnswers.projectKey}`,
                 date: new Date().toLocaleDateString(),
                 company: process.env.COMPANY_NAME || 'Your Company',
                 outputDir: process.env.OUTPUT_DIRECTORY || 'output',
                 fileName: `release_notes_project_${allAnswers.projectKey}_${Date.now()}.docx`
             };
             // Pass contentField to createDocument for new documents
             docFilePath = await createDocument(structuredContent, allAnswers.queryValue, useExistingDoc, existingDocPath, contentField); // Pass contentField
        }

        console.log(`✅ Release notes process completed. Document at: ${docFilePath}`);
    } catch (error) {
        console.error('Error generating release notes:', error.message);
    }
}

async function handleViewDocuments() {
    const outputDir = process.env.OUTPUT_DIRECTORY || 'output';
    try {
        const files = await fs.readdir(outputDir);
        if (files.length === 0) {
            console.log('No documents found in output directory.');
            return;
        }

        console.log('\nRecent Documents:');
        files.forEach(file => console.log(`- ${join(outputDir, file)}`));

         const answers = await inquirer.prompt([
            {
                type: 'confirm',
                name: 'openDocument',
                message: 'Do you want to open one of these documents?',
                default: false
            },
            {
                type: 'input',
                name: 'docFileName',
                message: 'Enter the filename to open:',
                when: (answers) => answers.openDocument,
                validate: async (input) => {
                    if (input.trim() === '') return 'Filename is required';
                    const fullPath = join(outputDir, input);
                    if (!await fs.pathExists(fullPath)) return 'File does not exist in output directory.';
                    if (!input.endsWith('.docx')) return 'Only .docx files can be opened.';
                    return true;
                }
            }
        ]);

        if(answers.openDocument && answers.docFileName) {
            const filePath = join(outputDir, answers.docFileName);
            documentHandler.openDocument(filePath); // Use the openDocument method from DocumentHandler
        }

    } catch (error) {
        console.error('Error viewing documents:', error.message);
    }
}

async function handleSettings() {
    console.log('\nConfigure Settings:');
    const settingsAnswers = await inquirer.prompt([
        {
            type: 'list',
            name: 'setting',
            message: 'Which setting would you like to configure?',
            choices: [
                'JIRA Base URL',
                'JIRA Email',
                'JIRA API Token',
                'Company Name',
                'Output Directory',
                'Back to Main Menu'
            ]
        }
    ]);

    switch (settingsAnswers.setting) {
        case 'JIRA Base URL':
            const baseUrlAnswer = await inquirer.prompt({
                type: 'input',
                name: 'value',
                message: `Enter JIRA Base URL (current: ${process.env.JIRA_BASE_URL || 'Not set'}):`,
                validate: input => input.trim() !== '' ? true : 'JIRA Base URL is required'
            });
            process.env.JIRA_BASE_URL = baseUrlAnswer.value;
            // Re-initialize JiraConnector after credentials are updated
            try {
                jiraConnector = new JiraConnector();
                console.log('JIRA Connector re-initialized with new credentials.');
            } catch (error) {
                console.error('Failed to re-initialize JIRA connector:', error.message);
            }
            break;
        case 'JIRA Email':
            const emailAnswer = await inquirer.prompt({
                type: 'input',
                name: 'value',
                message: `Enter JIRA Email (current: ${process.env.JIRA_EMAIL || 'Not set'}):`,
                validate: input => input.trim() !== '' ? true : 'JIRA Email is required'
            });
            process.env.JIRA_EMAIL = emailAnswer.value;
            // Re-initialize JiraConnector after credentials are updated
            try {
                jiraConnector = new JiraConnector();
                console.log('JIRA Connector re-initialized with new credentials.');
            } catch (error) {
                console.error('Failed to re-initialize JIRA connector:', error.message);
            }
            break;
        case 'JIRA API Token':
            const apiTokenAnswer = await inquirer.prompt({
                type: 'input',
                name: 'value',
                message: `Enter JIRA API Token (current: ${process.env.JIRA_API_TOKEN ? '********' : 'Not set'}):`,
                validate: input => input.trim() !== '' ? true : 'JIRA API Token is required'
            });
            process.env.JIRA_API_TOKEN = apiTokenAnswer.value;
            // Re-initialize JiraConnector after credentials are updated
            try {
                jiraConnector = new JiraConnector();
                console.log('JIRA Connector re-initialized with new credentials.');
            } catch (error) {
                console.error('Failed to re-initialize JIRA connector:', error.message);
            }
            break;
        case 'Company Name':
            const companyNameAnswer = await inquirer.prompt({
                type: 'input',
                name: 'value',
                message: `Enter Company Name (current: ${process.env.COMPANY_NAME || 'Not set'}):`,
                validate: input => input.trim() !== '' ? true : 'Company name is required'
            });
            process.env.COMPANY_NAME = companyNameAnswer.value;
            break;
        case 'Output Directory':
            const outputDirAnswer = await inquirer.prompt({
                type: 'input',
                name: 'value',
                message: `Enter Output Directory (current: ${process.env.OUTPUT_DIRECTORY || 'Not set'}):`,
                validate: input => input.trim() !== '' ? true : 'Output directory is required'
            });
            process.env.OUTPUT_DIRECTORY = outputDirAnswer.value;
            break;
        case 'Back to Main Menu':
            break;
    }

    console.log('\n✅ Settings saved to environment variables.');
    console.log('Please restart the application for the changes to take full effect.');
}

async function handleDocumentReview() {
    console.log('\nReview Document:');
    const answers = await inquirer.prompt([
        {
            type: 'input',
            name: 'docPath',
            message: 'Enter the full path to the document to review:',
            validate: async (input) => {
                if (input.trim() === '') return 'Path is required';
                if (!await fs.pathExists(input)) return 'File does not exist';
                if (!input.endsWith('.docx')) return 'Only .docx files can be reviewed.';
                return true;
            }
        }
    ]);

    try {
        console.log(`Reading document: ${answers.docPath}`);
        const documentText = await documentHandler.readExistingDocument(answers.docPath);

        console.log('\n--- AI Document Review ---');
        console.log('------------------------');

    } catch (error) {
        console.error('Error reviewing document:', error.message);
    }
}

// Add handleUserRequirementGeneration function placeholder
async function handleUserRequirementGeneration(allAnswers, categorizationFields) {
    console.log('\nGenerate User Requirement Document:');

    try {
        // Use the finalJqlQuery derived from all user inputs
        console.log(`Fetching JIRA data with JQL: ${allAnswers.finalJqlQuery}...`);
        const jiraTickets = await fetchJiraData('jql', allAnswers.finalJqlQuery);
        console.log('DEBUG: jiraTickets returned from fetchJiraData:', JSON.stringify(jiraTickets, null, 2));

        // Use the new dynamic structuring function for user requirements as well
        const structuredContent = structureContentFromTickets(jiraTickets, categorizationFields);

        console.log('Creating User Requirement Word document...');
        const docFilePath = await documentHandler.createUserRequirementDocument(structuredContent.sections, { // Pass sections for UR document
             sprintId: allAnswers.projectKey, // Using project key as part of metadata for UR
             outputDir: process.env.OUTPUT_DIRECTORY || 'output',
             fileName: `user_requirements_project_${allAnswers.projectKey}_${Date.now()}.docx`
        });

        console.log(`✅ User Requirement Document created successfully at: ${docFilePath}`);

    } catch (error) {
        console.error('Error generating User Requirement Document:', error.message);
    }
}

async function listAndSelectProject() {
    try {
        const projects = await jiraConnector.listProjects();
        if (!projects.length) {
            console.log('No projects found in your Jira instance.');
            return null;
        }
        console.log('\nAvailable Jira Projects:');
        projects.forEach(p => console.log(`- ${p.key}: ${p.name}`));
        const answer = await inquirer.prompt({
            type: 'input',
            name: 'projectKey',
            message: 'Enter your Jira Project Key (or copy from the list above):',
            validate: input => {
                if (!input.trim()) return 'Project Key cannot be empty.';
                if (!projects.some(p => p.key === input.trim().toUpperCase())) return 'Invalid project key. Please enter one from the list above.';
                return true;
            }
        });
        return answer.projectKey.trim().toUpperCase();
    } catch (error) {
        console.error('Could not fetch project list:', error.message);
        return null;
    }
}

// Replace the project key prompt in handleGenerateJiraDocument
async function handleGenerateJiraDocument() {
    // 1. List and select project key
    const projectKey = await listAndSelectProject();
    if (!projectKey) return;
    const baseJql = `project = "${projectKey}"`;

    // 2. Ask for Document Type
    const docTypeAnswers = await inquirer.prompt([
        {
            type: 'list',
            name: 'documentType',
            message: 'What type of document do you want to generate?',
            choices: [
                'Release Notes',
                'User Requirement Document',
                'Back to Main Menu'
            ]
        }
    ]);

    if (docTypeAnswers.documentType === 'Back to Main Menu') {
        return; // Exit if user chooses to go back
    }

    // 3. Ask for Categorization Fields
    const categorizationAnswers = await inquirer.prompt([
        {
            type: 'checkbox',
            name: 'categorizationFields',
            message: 'Select how you want to group issues in the document (choose one or more):',
            choices: [
                { name: 'Issue Type (e.g., Bug, Story, Task)', value: 'type' },
                { name: 'Status (e.g., To Do, In Progress, Done)', value: 'status' },
                { name: 'Priority (e.g., Highest, High, Medium)', value: 'priority' },
                { name: 'Assignee', value: 'assignee' },
                { name: 'Labels', value: 'labels' },
                { name: 'Components', value: 'components' },
                { name: 'Fix Versions', value: 'fixVersions' },
            ],
            default: ['type'],
        }
    ]);

    // 4. Conditionally Ask for Filter Values based on selected categorization fields
    const filterValueAnswers = {};
    for (const field of categorizationAnswers.categorizationFields) {
        let filterPrompt;
        if (field === 'priority') {
            filterPrompt = {
                type: 'checkbox',
                name: field,
                message: `Select desired ${field} values (or select All):`,
                choices: [
                    { name: 'High', value: 'High' },
                    { name: 'Medium', value: 'Medium' },
                    { name: 'Low', value: 'Low' },
                    { name: 'All (no filter for Priority)', value: 'all' }
                ],
                default: ['all']
            };
        } else {
            filterPrompt = {
                type: 'input',
                name: field,
                message: `Enter comma-separated ${field} values to filter by (or type 'all' for no filter):`,
                default: 'all',
                validate: input => !!input.trim() || "Value cannot be empty unless 'all' is chosen."
            };
        }
        const answer = await inquirer.prompt([filterPrompt]);
        filterValueAnswers[field] = answer[field];
    }

    // Construct the final JQL query based on projectKey and filterValueAnswers
    let dynamicFiltersJql = '';
    for (const field in filterValueAnswers) {
        const values = filterValueAnswers[field];
        if (values === 'all' || (Array.isArray(values) && values.includes('all'))) {
            continue; // Skip filter if 'all' is selected
        }

        if (Array.isArray(values)) { // For checkbox selections like priority
            const quotedValues = values.map(v => `\"${v}\"`).join(',');
            dynamicFiltersJql += ` AND ${field} IN (${quotedValues})`;
        } else { // For input fields like status, assignee, labels, etc.
            const trimmedValue = values.trim();
            if (field === 'labels' || field === 'components' || field === 'fixVersions' || field === 'type' || field === 'status') {
                const quotedValues = trimmedValue.split(',').map(v => `\"${v.trim()}\"`).join(',');
                dynamicFiltersJql += ` AND ${field} IN (${quotedValues})`;
            } else if (field === 'assignee') {
                dynamicFiltersJql += ` AND assignee = \"${trimmedValue}\"`;
            } else {
                dynamicFiltersJql += ` AND ${field} = \"${trimmedValue}\"`;
            }
        }
    }

    const finalJqlQuery = `${baseJql}${dynamicFiltersJql}`;

    // 5. & 6. Conditional prompts for Release Notes only
    const releaseNotesSpecificAnswers = {};
    if (docTypeAnswers.documentType === 'Release Notes') {
        const rnAnswers = await inquirer.prompt([
            {
                type: 'input',
                name: 'contentField',
                message: 'Enter the field to display in the ticket table (summary or description): ',
                default: 'summary',
                validate: input => ['summary', 'description'].includes(input.toLowerCase()) || "Please enter 'summary' or 'description'."
            },
            {
                type: 'list',
                name: 'docAction',
                message: 'Choose document action:',
                choices: ['Create New Document', 'Add to Existing Document (Template)'],
                default: 'Create New Document',
            },
            {
                type: 'input',
                name: 'existingDocPath',
                message: 'Enter the full path to your existing Word document template:',
                when: (answers) => answers.docAction === 'Add to Existing Document (Template)',
                validate: async (input) => {
                     if (input.trim() === '') return 'Path is required';
                     if (!await fs.pathExists(input)) return 'File does not exist';
                     return true;
                }
            }
        ]);
        Object.assign(releaseNotesSpecificAnswers, rnAnswers);
    }

    // Now, call the specific handlers with all collected answers
    // Combine all answers into one object for easier passing
    const allAnswers = {
        ...projectKey,
        ...docTypeAnswers,
        ...releaseNotesSpecificAnswers,
        finalJqlQuery: finalJqlQuery
    };

    if (docTypeAnswers.documentType === 'Release Notes') {
        await handleReleaseNotesGeneration(allAnswers, categorizationAnswers.categorizationFields);
    } else if (docTypeAnswers.documentType === 'User Requirement Document') {
        await handleUserRequirementGeneration(allAnswers, categorizationAnswers.categorizationFields);
    }
}

// Start the application
console.log('Welcome to AI Document Manager!');
showMainMenu().catch(error => {
    console.error('An error occurred:', error);
    process.exit(1);
});