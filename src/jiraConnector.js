import axios from 'axios';
import dotenv from 'dotenv';
dotenv.config();

export class JiraConnector {
    constructor() {
        this.baseUrl = process.env.JIRA_BASE_URL || 'https://vatsaada1.atlassian.net';
        this.email = process.env.JIRA_EMAIL;
        this.apiToken = process.env.JIRA_API_TOKEN;
    }

    /**
     * Fetches issues from Jira Cloud REST API using basic auth (email + API token)
     * @param {string} jqlQuery - The JQL query string to fetch issues.
     * @returns {Promise<Array>} Array of issues from the REST API
     */
    async getIssuesByJQL(jqlQuery) {
        if (!this.email || !this.apiToken) {
            throw new Error('JIRA_EMAIL and JIRA_API_TOKEN must be set in your .env file');
        }
        const url = `${this.baseUrl}/rest/api/3/search`;
        try {
            const response = await axios.get(url, {
                params: {
                    jql: jqlQuery,
                    maxResults: 100,
                    fields: 'key,summary,description,issuetype,status,priority,labels,components,fixVersions,assignee'
                },
                auth: {
                    username: this.email,
                    password: this.apiToken
                },
                headers: {
                    'Accept': 'application/json'
                }
            });
            const issues = response.data.issues || [];
            console.log(`Fetched ${issues.length} issues from Jira with JQL: "${jqlQuery}".`);
            return issues;
        } catch (error) {
            console.error(`Error fetching issues from Jira with JQL: "${jqlQuery}": ${error.message}`);
            if (error.response) {
                console.error(`Status: ${error.response.status}`);
                console.error(`Data: ${JSON.stringify(error.response.data)}`);
            }
            throw error;
        }
    }

    /**
     * Lists all available Jira projects (key and name)
     * @returns {Promise<Array>} Array of {key, name} objects
     */
    async listProjects() {
        if (!this.email || !this.apiToken) {
            throw new Error('JIRA_EMAIL and JIRA_API_TOKEN must be set in your .env file');
        }
        const url = `${this.baseUrl}/rest/api/3/project/search`;
        try {
            const response = await axios.get(url, {
                auth: {
                    username: this.email,
                    password: this.apiToken
                },
                headers: {
                    'Accept': 'application/json'
                }
            });
            const projects = response.data.values || [];
            return projects.map(p => ({ key: p.key, name: p.name }));
        } catch (error) {
            console.error('Error fetching Jira projects:', error.message);
            if (error.response) {
                console.error(`Status: ${error.response.status}`);
                console.error(`Data: ${JSON.stringify(error.response.data)}`);
            }
            throw error;
        }
    }

    /**
     * Formats JIRA issues for further processing
     * @param {Array} issues - Array of JIRA issues (from the real API)
     * @returns {Array} Formatted issues
     */
    formatIssuesForAI(issues) {
        return issues.map(issue => ({
            key: issue.key,
            summary: issue.fields.summary,
            description: typeof issue.fields.description === 'string' 
                         ? issue.fields.description 
                         : '',
            type: issue.fields.issuetype?.name || 'Unknown Type',
            priority: issue.fields.priority?.name || 'Unknown Priority',
            status: issue.fields.status?.name || 'Unknown Status',
            url: `${this.baseUrl}/browse/${issue.key}`
        }));
    }
} 