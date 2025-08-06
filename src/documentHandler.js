/**
 * DocumentHandler: Professional Word document generation and reading using docx and mammoth.
 */
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  PageNumber,
  Header,
  Footer,
  ImageRun,
  SectionType,
  TableLayoutType,
  VerticalAlign
} from 'docx';
import fs from 'fs-extra';
import path from 'path';
import mammoth from 'mammoth';
import { marked } from 'marked';

export class DocumentHandler {
  /**
   * Creates a new release notes document with professional formatting.
   * @param {Object} content - Structured content (sections, tickets, etc.)
   * @param {Object} metadata - Metadata (title, date, company, logoPath, etc.)
   * @returns {Promise<string>} Path to the generated document
   */
  async createReleaseNotes(content, metadata) {
    console.log('DEBUG: DocumentHandler.createReleaseNotes received content:', JSON.stringify(content, null, 2));
    console.log('DEBUG: DocumentHandler.createReleaseNotes received metadata:', JSON.stringify(metadata, null, 2));
    try {
      const {
        title = 'Release Notes',
        date = new Date().toLocaleDateString(),
        company = 'Your Company',
        logoPath = null,
        outputDir = './output',
        fileName = `release_notes_${Date.now()}.docx`,
        contentField = 'summary' // Default to summary
      } = metadata;

      // Branding: logo image if provided
      let logoImage = null;
      if (logoPath && await fs.pathExists(logoPath)) {
        const imageBuffer = await fs.readFile(logoPath);
        logoImage = new ImageRun({
          data: imageBuffer,
          transformation: { width: 100, height: 40 }
        });
      }

      // Header and Footer
      const header = new Header({
        children: [
          new Paragraph({
            children: [
              ...(logoImage ? [logoImage, new TextRun('   ')] : []),
              new TextRun({
                text: title,
                bold: true,
                size: 32,
                font: 'Arial'
              }),
              new TextRun({
                text: `   ${company}`,
                italics: true,
                size: 24,
                font: 'Arial'
              })
            ],
            alignment: AlignmentType.CENTER
          }),
          new Paragraph({
            text: `Date: ${date}`,
            alignment: AlignmentType.RIGHT,
            style: 'dateHeader'
          })
        ]
      });

      const footer = new Footer({
        children: [
          new Paragraph({
            children: [
              new TextRun('Page '),
              PageNumber.CURRENT,
              new TextRun(' of '),
              PageNumber.TOTAL_PAGES
            ],
            alignment: AlignmentType.CENTER
          })
        ]
      });

      // Title Page
      const docChildren = [
        new Paragraph({
          text: title,
          heading: HeadingLevel.TITLE,
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 }
        }),
        new Paragraph({
          text: company,
          heading: HeadingLevel.HEADING_2,
          alignment: AlignmentType.CENTER,
          spacing: { after: 200 }
        }),
        new Paragraph({
          text: `Date: ${date}`,
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 }
        }),
        new Paragraph({}) // Blank for spacing
      ];

      // Section Helper
      const addSection = (sectionTitle, items, type = 'bullets') => {
        if (!items || items.length === 0) return;
        docChildren.push(
          new Paragraph({
            text: sectionTitle,
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 }
          })
        );
        if (type === 'bullets') {
          items.forEach(item => {
            docChildren.push(
              new Paragraph({
                text: item.text, // Assuming item.text contains the bullet point content
                bullet: { level: 0 },
                spacing: { after: 100 }
              })
            );
          });
        } else if (type === 'numbered') {
          items.forEach(item => {
            docChildren.push(
              new Paragraph({
                text: item.text, // Assuming item.text contains the numbered list content
                numbering: { reference: 'numbered-list', level: 0 },
                spacing: { after: 100 }
              })
            );
          });
        }
      };

      // Add dynamically generated sections from content.sections
      if (content.sections && content.sections.length > 0) {
        content.sections.forEach(section => {
          // Determine the type of list (bullets or numbered) if needed, default to bullets
          // For now, assuming all content items within sections are simple text for bullets
          addSection(section.title, section.content, 'bullets'); // All items in `section.content` are `{ type: 'bullet', text: '...' }`
        });
      }

      // Add AI-enhanced notes section if present
      if (content.aiEnhancedNotes) {
        docChildren.push(
          new Paragraph({
            text: 'AI-Enhanced Release Notes',
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 }
          })
        );
        // Parse Markdown for standard sections
        const lines = content.aiEnhancedNotes.split('\n');
        let currentSection = null;
        let sectionBuffer = [];
        const flushSection = (title, buffer) => {
          if (!buffer.length) return;
          docChildren.push(new Paragraph({
            text: title,
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 100 }
          }));
          buffer.forEach(line => {
            if (line.trim()) {
              docChildren.push(new Paragraph({ text: line.trim() }));
            }
          });
        };
        let overviewBuffer = [];
        lines.forEach(line => {
          if (/^##?\s+Overview/i.test(line)) {
            flushSection(currentSection, sectionBuffer);
            currentSection = 'Overview';
            sectionBuffer = [];
          } else if (/^##?\s+New Features/i.test(line)) {
            flushSection(currentSection, sectionBuffer);
            currentSection = 'New Features';
            sectionBuffer = [];
          } else if (/^##?\s+Improvements/i.test(line)) {
            flushSection(currentSection, sectionBuffer);
            currentSection = 'Improvements';
            sectionBuffer = [];
          } else if (/^##?\s+Bug Fixes/i.test(line)) {
            flushSection(currentSection, sectionBuffer);
            currentSection = 'Bug Fixes';
            sectionBuffer = [];
          } else if (/^\|\s*Key\s*\|/i.test(line)) {
            // Table header, flush previous section
            flushSection(currentSection, sectionBuffer);
            currentSection = 'Ticket Table';
            sectionBuffer = [line];
          } else if (/^##?\s+/i.test(line)) {
            // Any other section
            flushSection(currentSection, sectionBuffer);
            currentSection = line.replace(/^##?\s+/, '');
            sectionBuffer = [];
          } else {
            sectionBuffer.push(line);
          }
        });
        flushSection(currentSection, sectionBuffer);
      }

      // Add Table for ticket info if provided
      if (content.tickets && content.tickets.length > 0) {
        docChildren.push(
          new Paragraph({
            text: 'Ticket Details',
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 400, after: 200 }
          })
        );
        docChildren.push(this.createTicketsTable(content.tickets, contentField)); // Pass contentField
      }

      // Page break before appendix/extra sections if needed
      if (content.appendix) {
        docChildren.push(new Paragraph({ children: [], pageBreakBefore: true }));
        docChildren.push(
          new Paragraph({
            text: 'Appendix',
            heading: HeadingLevel.HEADING_1
          })
        );
        docChildren.push(
          new Paragraph({
            text: content.appendix,
            spacing: { after: 200 }
          })
        );
      }

      // Document
      const doc = new Document({
        sections: [
          {
            properties: {
              type: SectionType.CONTINUOUS,
              page: {
                margin: {
                  top: 1440, // 1 inch
                  right: 1800, // Approximately 1.25 inches
                  bottom: 1440,
                  left: 1800,  // Approximately 1.25 inches
                },
              },
            },
            headers: { default: header },
            footers: { default: footer },
            children: docChildren
          }
        ],
        numbering: {
          config: [
            {
              reference: 'numbered-list',
              levels: [
                {
                  level: 0,
                  format: 'decimal',
                  text: '%1.',
                  alignment: AlignmentType.LEFT
                }
              ]
            }
          ]
        }
      });

      await fs.ensureDir(outputDir);
      const outPath = path.join(outputDir, fileName);
      const buffer = await Packer.toBuffer(doc);
      await fs.writeFile(outPath, buffer);
      return outPath;
    } catch (err) {
      console.error('Error creating release notes:', err);
      throw err;
    }
  }

  /**
   * Creates a table for ticket information with improved formatting and better column sizing.
   * @param {Array} tickets - Array of ticket objects
   * @returns {Table}
   */
  createTicketsTable(tickets, contentField = 'summary') {
    // Define column widths using percentages
    // Adjust these percentages based on your typical data and desired layout
    const columnWidthsInDXA = [800, 6000, 400, 900, 900]; // Increased summary width, reduced Key, Type, Status, Priority

    const tableRows = [
      new TableRow({
        children: [
          new TableCell({
            children: [new Paragraph({ text: 'Key', bold: true })],
            width: { size: columnWidthsInDXA[0], type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 0, bottom: 0, left: 50, right: 50 },
          }),
          new TableCell({
            children: [new Paragraph({ text: contentField.charAt(0).toUpperCase() + contentField.slice(1), bold: true })],
            width: { size: columnWidthsInDXA[1], type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 0, bottom: 0, left: 50, right: 50 },
          }),
          new TableCell({
            children: [new Paragraph({ text: 'Type', bold: true })],
            width: { size: columnWidthsInDXA[2], type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 0, bottom: 0, left: 50, right: 50 },
          }),
          new TableCell({
            children: [new Paragraph({ text: 'Status', bold: true })],
            width: { size: columnWidthsInDXA[3], type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 0, bottom: 0, left: 50, right: 50 },
          }),
          new TableCell({
            children: [new Paragraph({ text: 'Priority', bold: true })],
            width: { size: columnWidthsInDXA[4], type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 0, bottom: 0, left: 50, right: 50 },
          }),
        ],
      }),
      ...tickets.map(ticket =>
        new TableRow({
          children: [
            new TableCell({
              children: [new Paragraph({ text: ticket.key, font: 'Arial', size: 16, breakWords: true })],
              width: { size: columnWidthsInDXA[0], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              margins: { top: 0, bottom: 0, left: 50, right: 50 },
            }),
            new TableCell({
              children: [new Paragraph({ text: ticket[contentField], font: 'Arial', size: 16, breakWords: true })],
              width: { size: columnWidthsInDXA[1], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              margins: { top: 0, bottom: 0, left: 50, right: 50 },
            }),
            new TableCell({
              children: [new Paragraph({ text: ticket.type, font: 'Arial', size: 16, breakWords: true })],
              width: { size: columnWidthsInDXA[2], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              margins: { top: 0, bottom: 0, left: 50, right: 50 },
            }),
            new TableCell({
              children: [new Paragraph({ text: ticket.status, font: 'Arial', size: 16, breakWords: true })],
              width: { size: columnWidthsInDXA[3], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              margins: { top: 0, bottom: 0, left: 50, right: 50 },
            }),
            new TableCell({
              children: [new Paragraph({ text: ticket.priority, font: 'Arial', size: 16, breakWords: true })],
              width: { size: columnWidthsInDXA[4], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              margins: { top: 0, bottom: 0, left: 50, right: 50 },
            }),
          ],
        })
      ),
    ];

    return new Table({
      rows: tableRows,
      // Ensure the overall table width is 100% of the page
      width: { size: 9000, type: WidthType.DXA }, // Total table width in DXA
      alignment: AlignmentType.CENTER,
      columnWidths: columnWidthsInDXA, // Pass column widths here directly to the table
      // Add this to force fixed layout
      tableLayout: TableLayoutType.FIXED,
      // You can add borders here if desired
      // borders: { ... }
    });
  }

  /**
   * Reads and extracts text from an existing Word document using mammoth.
   * @param {string} filepath - Path to the .docx file
   * @returns {Promise<string>} Extracted text
   */
  async readExistingDocument(filepath) {
    try {
      const { value } = await mammoth.extractRawText({ path: filepath });
      return value;
    } catch (err) {
      console.error('Error reading document:', err);
      throw err;
    }
  }

  /**
   * Creates a document from a template using docx-templates.
   * @param {string} templatePath - Path to the .docx template
   * @param {Object} data - Data to fill in the template
   * @param {string} outputPath - Output file path
   * @returns {Promise<string>} Path to the generated document
   */
  async createFromTemplate(templatePath, data, outputPath) {
    try {
      const { createReport } = await import('docx-templates');
      const templateBuffer = await fs.readFile(templatePath);
      const buffer = await createReport({ template: templateBuffer, data });
      await fs.writeFile(outputPath, buffer);
      return outputPath;
    } catch (err) {
      console.error('Error creating document from template:', err);
      throw err;
    }
  }

  /**
   * Creates a User Requirement Document with basic formatting.
   * @param {Array<Object>} sections - Structured content as an array of sections (each with title and content).
   * @param {Object} metadata - Metadata (sprintId, outputDir, fileName, etc.)
   * @returns {Promise<string>} Path to the generated document
   */
  async createUserRequirementDocument(sections, metadata) {
    try {
      const {
        sprintId = 'Unknown',
        outputDir = './output',
        fileName = `user_requirements_sprint_${sprintId}_${Date.now()}.docx`,
        date = new Date().toLocaleDateString()
      } = metadata;

      const docChildren = [];

      // Title Page elements (similar to Release Notes)
      docChildren.push(
        new Paragraph({
          text: `User Requirements Document - Sprint ${sprintId}`,
          heading: HeadingLevel.TITLE,
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 }
        })
      );
      docChildren.push(
        new Paragraph({
          text: `Date: ${date}`,
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 }
        })
      );
      docChildren.push(new Paragraph({})); // Blank for spacing

      // Introduction Section (Placeholder)
      docChildren.push(
        new Paragraph({
          text: '1. Introduction',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 }
        })
      );
      docChildren.push(
        new Paragraph({
          text: 'This document outlines the user requirements for the features developed in this sprint.',
          spacing: { after: 200 }
        })
      );

      // Add the dynamically generated sections
      sections.forEach(section => {
          if (section.title && section.content && section.content.length > 0) {
              docChildren.push(
                  new Paragraph({
                      text: section.title,
                      heading: HeadingLevel.HEADING_1,
                      spacing: { before: 400, after: 200 }
                  })
              );
              section.content.forEach(item => {
                  docChildren.push(
                      new Paragraph({
                          text: item.text, // Assuming item.text contains the bullet point content
                          bullet: { level: 0 },
                          spacing: { after: 100 }
                      })
                  );
              });
          }
      });

      // Create the document
      const doc = new Document({
        sections: [
          {
            properties: {},
            children: docChildren,
          },
        ],
      });

      // Save the document
      await fs.ensureDir(outputDir);
      const outPath = path.join(outputDir, fileName);
      const buffer = await Packer.toBuffer(doc);
      await fs.writeFile(outPath, buffer);
      return outPath;

    } catch (err) {
      console.error('Error creating User Requirement Document:', err);
      throw err;
    }
  }
}

// -------------------
// Example Usage
// -------------------

async function example() {
  const handler = new DocumentHandler();

  // Example content and metadata
  const content = {
    newFeatures: [
      'Added user authentication (PROJ-101)',
      'Implemented dark mode (PROJ-104)'
    ],
    bugFixes: [
      'Fixed login bug (PROJ-103)'
    ],
    improvements: [
      'Optimized database queries (PROJ-102)'
    ],
    knownIssues: [
      'Intermittent logout issue on mobile'
    ],
    tickets: [
      { key: 'PROJ-101', summary: 'User authentication', type: 'Feature', status: 'Done', priority: 'High' },
      { key: 'PROJ-102', summary: 'Optimize queries', type: 'Improvement', status: 'Done', priority: 'Medium' },
      { key: 'PROJ-103', summary: 'Login bug', type: 'Bug', status: 'Done', priority: 'High' }
    ],
    appendix: 'For more details, contact the dev team.',
    aiEnhancedNotes: '# AI-Enhanced Release Notes\n\n## New Features\n\n- Added user authentication (PROJ-101)\n- Implemented dark mode (PROJ-104)\n\n## Bug Fixes\n\n- Fixed login bug (PROJ-103)\n\n## Improvements\n\n- Optimized database queries (PROJ-102)\n\n## Known Issues\n\n- Intermittent logout issue on mobile'
  };

  const metadata = {
    title: 'Release Notes - Sprint 42',
    date: '2024-06-04',
    company: 'Acme Corp',
    logoPath: './src/templates/logo.png', // Optional
    outputDir: './output',
    fileName: 'release_notes_sprint_42.docx'
  };

  // Create a new release notes document
  const docPath = await handler.createReleaseNotes(content, metadata);
  console.log('Release notes created at:', docPath);

  // Read an existing document
  const text = await handler.readExistingDocument(docPath);
  console.log('Extracted text:', text);

  // Create from template
  // await handler.createFromTemplate('./src/templates/release_notes_template.docx', { ...content, ...metadata }, './output/from_template.docx');

  // Uncomment to run the example
  // example();
}

// Uncomment to run the example
// example(); 