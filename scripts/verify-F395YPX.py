"""Check the public surfaces and link direction used by the editorial pilot."""
import subprocess
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree

SITE = "https://dirhaven.com"
GUIDES = [SITE + "/discover/open-directories/", SITE + "/discover/internet-archive-folder/"]
SOURCE = "https://peach.blender.org/about/"


def fetch(url):
    return subprocess.check_output(
        ["curl", "--fail", "--silent", "--show-error", "--max-time", "20", url],
        text=True,
    )


class Page(HTMLParser):
    def __init__(self, url, html):
        super().__init__()
        self.links = set()
        self.canonicals = set()
        self.title = False
        self.url = url
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "title":
            self.title = True
        if not attrs.get("href"):
            return
        href = urljoin(self.url, attrs["href"])
        if tag == "a":
            self.links.add(href)
        if tag == "link" and "canonical" in attrs.get("rel", "").lower().split():
            self.canonicals.add(href)


def cites_guide(page):
    return urlsplit(page.url).hostname != "dirhaven.com" and bool(page.links.intersection(GUIDES))


def main():
    sitemap = ElementTree.fromstring(fetch(SITE + "/sitemap.xml"))
    urls = {loc.text for loc in sitemap.findall(".//{http://www.sitemaps.org/schemas/sitemap/0.9}loc")}
    pages = [Page(url, fetch(url)) for url in GUIDES]
    source = Page(SOURCE, fetch(SOURCE))
    checks = [(f"sitemap includes {url}", url in urls) for url in GUIDES]
    checks.extend((f"guide declares own canonical {page.url}", page.canonicals == {page.url}) for page in pages)
    checks.extend([
        ("archive guide cites Blender project page", SOURCE in pages[1].links),
        ("Blender returned a titled HTML page with anchors", source.title and bool(source.links)),
        ("outbound citation earns zero inbound credit", not cites_guide(pages[1])),
        ("external anchor to exact guide is recognized (fixture)",
         cites_guide(Page("https://publisher.example/", f'<a href="{GUIDES[1]}">Guide</a>'))),
    ])
    for label, passed in checks:
        print("PASS" if passed else "FAIL", label)
    print("Blender source HTML links to either exact guide URL:", cites_guide(source))
    passed = sum(ok for _, ok in checks)
    print(f"{passed}/{len(checks)} passed")
    return int(passed != len(checks))


if __name__ == "__main__":
    raise SystemExit(main())
