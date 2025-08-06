import { JiraConnector } from './jiraConnector.js';

async function main() {
  const jira = new JiraConnector();
  const projects = await jira.listProjects();
  console.log('Projects visible to this user:');
  projects.forEach(p => console.log(`${p.key}: ${p.name}`));
}
main().catch(e => console.error(e)); 