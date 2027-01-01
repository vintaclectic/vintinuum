'use strict';
/**
 * What each finding means, in words a site owner can use. One entry per rule;
 * the key is the finding id and never changes, so week-to-week comparison works.
 */
const R = (category, severity, title, why, fix) => ({ category, severity, title, why, fix });
module.exports = {
  // ── can people reach it ──
  'site-unreachable': R('reliability', 'high', 'The site could not be reached', 'Visitors get an error instead of your site.', 'Check that the hosting is running and the domain points to it.'),
  'site-error': R('reliability', 'high', 'The home page answers with an error', 'Visitors and search engines see an error page.', 'Look at the hosting error log for this address and restore the page.'),
  'redirect-broken': R('reliability', 'high', 'The address redirects in a circle or to a bad address', 'Browsers give up and show an error.', 'Point the redirect straight at the final address.'),
  'redirect-off-site': R('reliability', 'medium', 'The address sends visitors to a different domain', 'We stop at the edge of the sites you approved, so the page behind this was not checked.', 'If the other domain is yours, add it to the approved list. If not, remove the redirect.'),
  'tls-invalid': R('security', 'high', 'The security certificate does not work for this address', 'Browsers show a full-page warning, and most visitors leave.', 'Issue a certificate that covers this exact address, or retire the address.'),
  'tls-expiring': R('security', 'medium', 'The security certificate expires within 14 days', 'When it lapses, browsers block the site with a warning.', 'Renew it now and check that automatic renewal is on.'),
  'no-https-redirect': R('security', 'medium', 'The plain http address does not move visitors to https', 'People who type the address without https stay on an unprotected connection.', 'Turn on the "always use https" setting at the host.'),
  'redirect-chain': R('performance', 'low', 'The address takes several redirects to load', 'Each hop adds waiting time before anything appears.', 'Redirect directly to the final address.'),
  'broken-link': R('reliability', 'high', 'Links on the site lead to missing pages', 'Visitors who click them hit a dead end.', 'Correct the address, restore the page, or remove the link.'),
  'broken-asset': R('reliability', 'high', 'Images, styles or scripts fail to load', 'Parts of the page look broken or stop working.', 'Upload the missing file again or correct its address.'),
  'bad-link': R('reliability', 'medium', 'Links have an empty or unreadable address', 'They look clickable but go nowhere.', 'Give each link a real address, or remove it.'),
  'soft-404': R('seo', 'medium', 'Missing pages answer as if they exist', 'Search engines can index junk addresses, and broken links here cannot be detected reliably.', 'Make the server answer 404 for pages that do not exist.'),
  // ── can everyone use it ──
  'img-alt': R('accessibility', 'high', 'Images have no text description', 'Screen readers cannot say what the image shows.', 'Add an alt text to each image. Use an empty alt for pure decoration.'),
  'html-lang': R('accessibility', 'medium', 'The page does not state its language', 'Screen readers may read it with the wrong pronunciation.', 'Add a language to the html tag, for example lang="en".'),
  'no-headings': R('accessibility', 'medium', 'The page has no headings', 'Screen reader users and search engines use headings to find their way.', 'Mark section titles as headings.'),
  'no-h1': R('accessibility', 'low', 'The page has no main heading', 'The main heading tells readers and search engines what the page is about.', 'Mark the page title as the h1.'),
  'control-name': R('accessibility', 'high', 'Buttons or links have no name', 'A screen reader announces only "button" or "link".', 'Add visible text or an aria-label.'),
  'input-label': R('accessibility', 'high', 'Form fields have no label', 'People using a screen reader cannot tell what to type.', 'Connect a label to each field. A placeholder alone is not enough.'),
  'zoom-blocked': R('accessibility', 'medium', 'The page stops visitors from zooming', 'People with low vision cannot enlarge the text.', 'Remove user-scalable=no and maximum-scale=1 from the viewport tag.'),
  'no-viewport': R('accessibility', 'high', 'The page is not set up for phones', 'Phones show a shrunken desktop page.', 'Add the standard viewport tag.'),
  // ── can people find it ──
  'no-title': R('seo', 'high', 'The page has no title', 'The title is the headline in search results and browser tabs.', 'Add a short, specific title.'),
  'no-description': R('seo', 'medium', 'The page has no description', 'Search engines pick random text for the result snippet.', 'Add a one or two sentence meta description.'),
  'noindex': R('seo', 'medium', 'The page asks search engines to stay away', 'It will not appear in search results.', 'If that is not intended, remove the noindex tag or header.'),
  // ── is it quick and safe ──
  'heavy-html': R('performance', 'medium', 'The page itself is large to download', 'It takes longer to appear, most of all on phones.', 'Move inline styles, scripts and data into separate cached files.'),
  'no-compression': R('performance', 'medium', 'The page is sent uncompressed', 'Visitors download several times more than needed.', 'Turn on gzip or brotli at the host.'),
  'slow-response': R('performance', 'medium', 'The server is slow to answer', 'Visitors wait on a blank screen.', 'Check the hosting load, or put a cache in front.'),
  'blocking-script': R('performance', 'low', 'Scripts hold up the page before it can show', 'The browser stops drawing until each one has loaded.', 'Add defer or async to scripts in the page head.'),
  'heavy-asset': R('performance', 'medium', 'Some files are very large', 'They slow the page and use up mobile data.', 'Compress or resize them.'),
  'mixed-content': R('security', 'high', 'A secure page loads insecure files', 'Browsers block them or mark the page as not secure.', 'Load them over https.'),
  'page-too-large': R('performance', 'high', 'The page is too large to read fully', 'We stopped at the size limit, so findings cover only the first part.', 'Split the page or load the long parts later.'),
  'page-unreadable': R('reliability', 'medium', 'A page could not be read', 'It timed out or answered with something a browser cannot use.', 'Open the page and check it loads.'),
};
