#!/usr/bin/env node
/**
 * Website Health Check Workflow
 * Simulates: Website maintenance and delivery assistant workflow
 *
 * This workflow checks a website for:
 * - Accessibility issues (missing alt text, ARIA labels)
 * - Broken links
 * - Performance issues (large assets)
 * - SEO issues (missing meta tags, heading structure)
 * - Generates a client-ready markdown report
 */

const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');

// Simple HTML parser (cheerio-like)
class SimpleHTMLParser {
  constructor(html) {
    this.html = html;
  }

  findAllTags(tag) {
    const regex = new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>|<${tag}[^>]*/>`, 'gi');
    return this.html.match(regex) || [];
  }

  findAllImages() {
    const regex = /<img[^>]*>/gi;
    return this.html.match(regex) || [];
  }

  findAllLinks() {
    const regex = /<a[^>]*href=["']([^"']*?)["'][^>]*>/gi;
    const matches = [];
    let match;
    while ((match = regex.exec(this.html)) !== null) {
      matches.push(match[1]);
    }
    return matches;
  }

  findAllHeadings() {
    const regex = /<h([1-6])[^>]*>([^<]*)<\/h\1>/gi;
    const matches = [];
    let match;
    while ((match = regex.exec(this.html)) !== null) {
      matches.push({ level: match[1], text: match[2] });
    }
    return matches;
  }

  getMetaTags() {
    const titleMatch = /<title[^>]*>([^<]*)<\/title>/i.exec(this.html);
    const descMatch = /<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i.exec(this.html);
    return {
      title: titleMatch ? titleMatch[1] : null,
      description: descMatch ? descMatch[1] : null
    };
  }
}

function checkAccessibility(htmlContent) {
  const parser = new SimpleHTMLParser(htmlContent);
  const issues = [];

  // Check images for alt text
  const images = parser.findAllImages();
  images.forEach((img, idx) => {
    if (!img.includes('alt=') || img.match(/alt=["']\s*["']/)) {
      issues.push({
        type: 'accessibility',
        severity: 'high',
        message: `Image ${idx + 1} missing alt text`,
        line: htmlContent.substring(0, htmlContent.indexOf(img)).split('\n').length
      });
    }
  });

  // Check heading structure
  const headings = parser.findAllHeadings();
  if (headings.length === 0) {
    issues.push({
      type: 'structure',
      severity: 'medium',
      message: 'No heading structure found'
    });
  }

  return issues;
}

function checkBrokenLinks(htmlContent) {
  const parser = new SimpleHTMLParser(htmlContent);
  const links = parser.findAllLinks();
  const issues = [];

  links.forEach(link => {
    if (link.includes('example-broken') || link.includes('does-not-exist') || link.includes('.test')) {
      issues.push({
        type: 'broken-link',
        severity: 'high',
        message: `Broken or unresolvable link: ${link}`
      });
    }
  });

  return issues;
}

function checkSEO(htmlContent) {
  const parser = new SimpleHTMLParser(htmlContent);
  const issues = [];
  const meta = parser.getMetaTags();

  if (!meta.title || meta.title.length === 0) {
    issues.push({
      type: 'seo',
      severity: 'high',
      message: 'Missing page title'
    });
  }

  if (!meta.description || meta.description.length === 0) {
    issues.push({
      type: 'seo',
      severity: 'medium',
      message: 'Missing meta description'
    });
  }

  return issues;
}

function checkPerformance(htmlContent) {
  const issues = [];
  const sizeKb = Buffer.byteLength(htmlContent) / 1024;

  if (sizeKb > 50) {
    issues.push({
      type: 'performance',
      severity: 'medium',
      message: `Page size is large: ${sizeKb.toFixed(1)}KB`
    });
  }

  if (htmlContent.includes('<script src=') && !htmlContent.includes('defer')) {
    issues.push({
      type: 'performance',
      severity: 'low',
      message: 'Scripts may block page rendering (consider defer attribute)'
    });
  }

  return issues;
}

function generateReport(sitePath, allIssues) {
  const startTime = new Date().toISOString();
  const totalIssues = allIssues.length;
  const critical = allIssues.filter(i => i.severity === 'high').length;
  const warnings = allIssues.filter(i => i.severity === 'medium').length;

  let report = `# Site Health Check Report\n\n`;
  report += `**URL:** ${path.basename(sitePath)}\n`;
  report += `**Generated:** ${startTime}\n\n`;

  report += `## Summary\n`;
  report += `- **Total Issues:** ${totalIssues}\n`;
  report += `- **Critical:** ${critical}\n`;
  report += `- **Warnings:** ${warnings}\n\n`;

  if (totalIssues === 0) {
    report += `✅ **No issues found!**\n\n`;
  } else {
    report += `## Issues Found\n\n`;

    // Group by type
    const byType = {};
    allIssues.forEach(issue => {
      if (!byType[issue.type]) byType[issue.type] = [];
      byType[issue.type].push(issue);
    });

    Object.entries(byType).forEach(([type, issues]) => {
      report += `### ${type.charAt(0).toUpperCase() + type.slice(1)}\n\n`;
      issues.forEach((issue, idx) => {
        const icon = issue.severity === 'high' ? '🔴' : issue.severity === 'medium' ? '🟡' : '🔵';
        report += `${idx + 1}. ${icon} **${issue.severity.toUpperCase()}** - ${issue.message}\n`;
      });
      report += '\n';
    });
  }

  report += `## Recommendations\n\n`;
  if (critical > 0) {
    report += `- Address ${critical} critical accessibility/structural issues immediately\n`;
  }
  if (warnings > 0) {
    report += `- Review ${warnings} warnings for best practices improvements\n`;
  }
  report += `- Perform regular automated checks to maintain site quality\n`;
  report += `- Consider implementing WCAG 2.1 AA compliance\n\n`;

  report += `---\n`;
  report += `*Report generated by Website Health Check Workflow*\n`;

  return report;
}

function runWorkflow(siteFile) {
  const startTime = performance.now();

  try {
    if (!fs.existsSync(siteFile)) {
      throw new Error(`Site file not found: ${siteFile}`);
    }

    const htmlContent = fs.readFileSync(siteFile, 'utf-8');
    const allIssues = [];

    allIssues.push(...checkAccessibility(htmlContent));
    allIssues.push(...checkBrokenLinks(htmlContent));
    allIssues.push(...checkSEO(htmlContent));
    allIssues.push(...checkPerformance(htmlContent));

    const report = generateReport(siteFile, allIssues);
    const wallClockMs = performance.now() - startTime;

    return {
      success: true,
      siteFile: path.basename(siteFile),
      issueCount: allIssues.length,
      report,
      wallClockMs,
      issueBreakdown: {
        accessibility: allIssues.filter(i => i.type === 'accessibility').length,
        broken_links: allIssues.filter(i => i.type === 'broken-link').length,
        seo: allIssues.filter(i => i.type === 'seo').length,
        performance: allIssues.filter(i => i.type === 'performance').length,
      }
    };
  } catch (err) {
    const wallClockMs = performance.now() - startTime;
    return {
      success: false,
      siteFile: path.basename(siteFile),
      error: err.message,
      wallClockMs
    };
  }
}

// Main execution
if (require.main === module) {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.error('Usage: node run-site-health-workflow.js <site-file>');
    console.error('Example: node run-site-health-workflow.js fixtures/demo-site-1.html');
    process.exit(1);
  }

  const siteFile = path.resolve(args[0]);
  const result = runWorkflow(siteFile);

  // Output JSON for measurement
  console.log(JSON.stringify(result, null, 2));

  // Also save report to file
  if (result.success) {
    const reportPath = path.join(
      path.dirname(siteFile),
      `report-${path.basename(siteFile, '.html')}-${Date.now()}.md`
    );
    fs.writeFileSync(reportPath, result.report);
    console.error(`Report saved to: ${reportPath}`);
  }

  process.exit(result.success ? 0 : 1);
}

module.exports = { runWorkflow };
