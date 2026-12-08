from html.parser import HTMLParser
from pathlib import Path
import re
import unittest


class ResearchPageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = []
        self.theme_ids = []
        self.current_theme_id = None
        self.representative_works = {}
        self.theme_publications = {}
        self.vision_count = 0
        self.main_count = 0
        self.h1_count = 0
        self.scripts = []
        self.local_anchors = []
        self.language_links = {}
        self.unwired_theme_links = []
        self.aria_controls = []
        self.html_lang = None
        self.meta = {}
        self.text = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            self.html_lang = attrs.get("lang")
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        if tag == "main" or attrs.get("role") == "main":
            self.main_count += 1
        if tag == "h1":
            self.h1_count += 1
        if "data-theme-card" in attrs:
            self.current_theme_id = attrs.get("data-theme-id")
            self.theme_ids.append(self.current_theme_id)
            self.theme_publications[self.current_theme_id] = []
        if attrs.get("data-representative-work") and self.current_theme_id:
            self.representative_works[self.current_theme_id] = attrs["data-representative-work"]
        if attrs.get("data-publication-id") and self.current_theme_id:
            self.theme_publications[self.current_theme_id].append(attrs["data-publication-id"])
        if "data-vision-card" in attrs:
            self.vision_count += 1
        if tag == "script" and attrs.get("src"):
            self.scripts.append(attrs["src"])
        if tag == "a" and attrs.get("href", "").startswith("#"):
            self.local_anchors.append(attrs["href"][1:])
        if tag == "a" and attrs.get("href", "").startswith("#theme-"):
            required = ("data-theme-link", "data-theme-id", "data-vision")
            if any(attribute not in attrs for attribute in required):
                self.unwired_theme_links.append(attrs["href"])
        if tag == "a" and attrs.get("hreflang") and attrs.get("href"):
            self.language_links[attrs["hreflang"]] = attrs["href"]
        if attrs.get("aria-controls"):
            self.aria_controls.extend(attrs["aria-controls"].split())
        if tag == "meta" and attrs.get("property") and attrs.get("content"):
            self.meta[attrs["property"]] = attrs["content"]

    def handle_data(self, data):
        value = data.strip()
        if value:
            self.text.append(value)

    def handle_endtag(self, tag):
        if tag == "article" and self.current_theme_id:
            self.current_theme_id = None


class ResearchRenderedPagesTest(unittest.TestCase):
    """Validate the built research pages after Jekyll has rendered them."""

    site = Path(__file__).resolve().parents[1] / "_site"
    root = Path(__file__).resolve().parents[1]

    representative_works = {
        "ibr-dynamics": "WRK-029",
        "operating-boundaries": "WRK-038",
        "dynamic-decisions": "WRK-030",
        "resilience-security": "WRK-002",
        "trustworthy-ai": "WRK-031",
        "engineering-agents": "WRK-004",
        "decision-intelligence": "WRK-040",
        "ai-infrastructure": "WRK-003",
    }

    publication_counts = {
        "ibr-dynamics": 19,
        "operating-boundaries": 25,
        "dynamic-decisions": 18,
        "resilience-security": 8,
        "trustworthy-ai": 7,
        "engineering-agents": 3,
        "decision-intelligence": 6,
        "ai-infrastructure": 4,
    }

    @classmethod
    def parse(cls, relative_path):
        path = cls.site / relative_path
        if not path.is_file():
            raise AssertionError(f"Missing generated page: {relative_path}")
        parser = ResearchPageParser()
        parser.feed(path.read_text(encoding="utf-8"))
        return parser

    def test_english_and_chinese_pages_share_the_same_structure(self):
        english = self.parse("research/index.html")
        chinese = self.parse("zh/research/index.html")

        self.assertEqual("en-US", english.html_lang)
        self.assertEqual("zh-CN", chinese.html_lang)
        self.assertEqual(2, english.vision_count)
        self.assertEqual(2, chinese.vision_count)
        self.assertEqual(8, len(english.theme_ids))
        self.assertEqual(english.theme_ids, chinese.theme_ids)
        self.assertTrue(english.language_links["en"].endswith("/research/"))
        self.assertTrue(english.language_links["zh-CN"].endswith("/zh/research/"))
        self.assertEqual(english.language_links, chinese.language_links)

        for page in (english, chinese):
            self.assertEqual(1, page.main_count)
            self.assertEqual(1, page.h1_count)
            self.assertEqual(len(page.ids), len(set(page.ids)), "Duplicate HTML IDs")
            self.assertEqual(1, sum(src.endswith("/research-landscape.js") for src in page.scripts))
            self.assertIn("main", page.local_anchors)
            self.assertTrue(set(page.local_anchors).issubset(set(page.ids)))
            self.assertTrue(set(page.aria_controls).issubset(set(page.ids)))
            self.assertEqual([], page.unwired_theme_links)

        self.assertIn(
            "Physics-grounded intelligence for IBR-dominant Power System",
            english.text,
        )
        self.assertIn("电力电子与人工智能驱动的新型电力系统", chinese.text)
        self.assertIn("Representative work", english.text)
        self.assertIn("Related research outputs", english.text)
        self.assertIn("代表性成果", chinese.text)
        self.assertIn("相关成果", chinese.text)
        self.assertTrue(any(text.startswith("展开研究问题与相关成果：") for text in chinese.text))
        self.assertIn("代表性", chinese.text)
        self.assertIn("研究成果", chinese.text)
        self.assertNotIn("精选", chinese.text)

        for page in (english, chinese):
            self.assertEqual(self.representative_works, page.representative_works)
            self.assertEqual(
                self.publication_counts,
                {theme_id: len(work_ids) for theme_id, work_ids in page.theme_publications.items()},
            )
            self.assertEqual(
                {f"WRK-{number:03d}" for number in range(1, 61)}
                | {"WRK-063", "WRK-069", "WRK-074", "WRK-075", "WRK-076", "WRK-077", "WRK-084", "WRK-085"},
                {work_id for work_ids in page.theme_publications.values() for work_id in work_ids},
            )
            self.assertEqual(
                {"WRK-004", "WRK-063", "WRK-074"},
                set(page.theme_publications["engineering-agents"]),
            )
            self.assertEqual(
                {"trustworthy-ai", "decision-intelligence"},
                {
                    theme_id
                    for theme_id, work_ids in page.theme_publications.items()
                    if "WRK-085" in work_ids
                },
            )
            self.assertEqual(
                {"dynamic-decisions", "ai-infrastructure"},
                {
                    theme_id
                    for theme_id, work_ids in page.theme_publications.items()
                    if "WRK-069" in work_ids
                },
            )
            self.assertEqual(
                {"dynamic-decisions"},
                {
                    theme_id
                    for theme_id, work_ids in page.theme_publications.items()
                    if "WRK-084" in work_ids
                },
            )

        english_html = (self.site / "research/index.html").read_text(encoding="utf-8")
        chinese_html = (self.site / "zh/research/index.html").read_text(encoding="utf-8")
        self.assertNotIn("Public ·", english_html)
        self.assertNotIn("已公开 ·", chinese_html)
        self.assertNotIn("Selected public outputs", english_html)
        self.assertNotIn("精选公开产出", chinese_html)
        self.assertNotIn("公开研究成果", chinese_html)
        self.assertNotIn("rejected", english_html.lower())
        self.assertNotIn("under review", english_html.lower())
        for html in (english_html, chinese_html):
            self.assertIn("Empowering Scientific Datasets with Large Language Models", html)
            self.assertIn("Power-Flow Benchmark for LLM-based Power System Agent Evaluation (PFBench)", html)
            self.assertIn('data-publication-id="WRK-063"', html)
            self.assertIn('data-publication-id="WRK-074"', html)
            self.assertIn("citation_for_view=qqcJQ4UAAAAJ:M3NEmzRMIkIC", html)
            self.assertIn("https://doi.org/10.21227/jnrm-q720", html)
            self.assertIn("Bridging Artificial Intelligence and Power Systems Education Using a Hands-On Executable Framework", html)
            self.assertIn('data-publication-id="WRK-085"', html)
            self.assertIn("https://arxiv.org/abs/2608.02599", html)
            self.assertIn("Techno-economic boundary analysis of small modular reactor cogeneration for hyperscale data center IT and cooling loads", html)
            self.assertIn('data-publication-id="WRK-069"', html)
            self.assertIn("https://doi.org/10.1016/j.enconman.2026.122376", html)
            self.assertIn("2027 · Energy Conversion and Management", html)
            self.assertIn("Security-Constrained Operation of IBR-Dominated Power Systems: Static and Dynamic Security Across Preventive and Corrective Decisions", html)
            self.assertIn('data-publication-id="WRK-084"', html)
            self.assertIn("https://arxiv.org/abs/2608.12609", html)
        self.assertIn('href="/publications/#2020"', english_html)
        self.assertIn('href="/zh/publications/#2020"', chinese_html)
        self.assertNotIn('href="/publications/#', chinese_html)

        for relative_path in ("publications/index.html", "zh/publications/index.html"):
            publications_html = (self.site / relative_path).read_text(encoding="utf-8")
            self.assertIn(
                "Bridging Artificial Intelligence and Power Systems Education Using a Hands-On Executable Framework",
                publications_html,
            )
            self.assertIn("https://arxiv.org/abs/2608.02599", publications_html)
            self.assertIn("arXiv preprint arXiv:2608.02599, 2026", publications_html)
            self.assertIn("https://arxiv.org/abs/2608.10999", publications_html)
            self.assertIn('href="#2027"', publications_html)
            self.assertIn("https://www.sciencedirect.com/science/article/abs/pii/S0196890426013452", publications_html)
            self.assertIn("https://doi.org/10.1016/j.enconman.2026.122376", publications_html)
            self.assertIn("vol. 372, 122376, January 2027", publications_html)
            self.assertNotIn("arXiv preprint arXiv:2608.10999", publications_html)
            self.assertIn("https://arxiv.org/abs/2608.12609", publications_html)
            self.assertIn("arXiv preprint arXiv:2608.12609, 2026", publications_html)

    def test_social_preview_exists_and_other_pages_do_not_load_research_script(self):
        english = self.parse("research/index.html")
        expected_url = "https://shebuxin.github.io/images/research/research-portfolio-og.png"
        self.assertEqual(expected_url, english.meta.get("og:image"))
        self.assertTrue(
            (self.site / "images/research/research-portfolio-og.png").is_file()
        )

        home = self.parse("index.html")
        self.assertFalse(any(src.endswith("/research-landscape.js") for src in home.scripts))

    def test_research_palette_uses_restrained_academic_colors(self):
        stylesheet = (self.root / "_sass/_research.scss").read_text(encoding="utf-8")
        self.assertNotIn("radial-gradient", stylesheet)
        self.assertNotIn("linear-gradient", stylesheet)
        self.assertNotIn("#5d4aa0", stylesheet.lower())
        self.assertNotIn("#25657f", stylesheet.lower())
        self.assertNotIn("border-radius: 999", stylesheet)
        self.assertIn("$research-physical: #234a63", stylesheet)
        self.assertIn("$research-intelligent: #6a3f4b", stylesheet)
        self.assertIn(".research-theme:has(> .research-theme__details[open])", stylesheet)

    def test_home_publications_and_teaching_refinements(self):
        english_home = (self.site / "index.html").read_text(encoding="utf-8")
        chinese_home = (self.site / "zh/index.html").read_text(encoding="utf-8")
        english_teaching = (self.site / "teaching/index.html").read_text(encoding="utf-8")
        chinese_teaching = (self.site / "zh/teaching/index.html").read_text(encoding="utf-8")
        chinese_publications = (self.site / "zh/publications/index.html").read_text(encoding="utf-8")

        selected_titles = [
            "Virtual Inertia Scheduling (VIS) for Real-Time Economic Dispatch",
            "Inverter PQ Control With Trajectory Tracking Capability",
            "PFAgent: A Tractable and Self-Evolving Power-Flow Agent",
        ]
        for prefix, home in (("", english_home), ("/zh", chinese_home)):
            parsed = self.parse(f"{prefix}/index.html".lstrip("/"))
            self.assertEqual(parsed.main_count, 1)
            self.assertEqual(parsed.h1_count, 1)
            self.assertLess(parsed.ids.index("me"), parsed.ids.index("research"))
            actions = home.split('class="home__actions"', 1)[1].split("</nav>", 1)[0]
            self.assertEqual(
                [f"{prefix}/{path}/" for path in ("research", "publications", "teaching")],
                re.findall(r'href="([^"]+)"', actions),
            )
            selected = home.split('id="pub"', 1)[1].split("</section>", 1)[0]
            entries = re.findall(r"<li>(.*?)</li>", selected, re.S)
            self.assertEqual(len(entries), len(selected_titles))
            for title, entry in zip(selected_titles, entries):
                self.assertIn(title, entry)
                self.assertRegex(entry, r"<span>[^<]+ · 20\d{2}</span>")
                self.assertNotIn("doi:", entry.lower())

            map_section = home.split('id="connections"', 1)[1].split("</section>", 1)[0]
            self.assertIn("data-collaborator-data", map_section)
            self.assertIn("data-map-fallback", map_section)
            self.assertNotIn("data-visitor-data", map_section)
            self.assertNotIn("visitor:", map_section)

        role_labels = r'<span class="teaching-course__role">([^<]+)</span>'
        self.assertEqual(
            ["Contributed to", "Responsible for", "Responsible for", "Responsible for"],
            re.findall(role_labels, english_teaching),
        )
        self.assertEqual(["参与", "负责", "负责", "负责"], re.findall(role_labels, chinese_teaching))
        self.assertNotIn("正式标题保留其原始发表语言", chinese_publications)

    def test_bilingual_home_background_and_retired_cv_routes(self):
        english_home = (self.site / "index.html").read_text(encoding="utf-8")
        chinese_home = (self.site / "zh/index.html").read_text(encoding="utf-8")

        for home in (english_home, chinese_home):
            background = home.split('id="background"', 1)[1].split("</section>", 1)[0]
            self.assertEqual(
                re.findall(r'<details id="([^"]+)"', background),
                ["work", "edu", "service", "award"],
            )
            hero = home.split("</header>", 1)[0]
            self.assertIn("Intelligent Power", hero)
            self.assertIn('href="#award-ieee"', hero)
            self.assertIn('href="#award-pnnl"', hero)
            self.assertLess(home.index('id="overview"'), home.index('id="research"'))

            honors = background.split('<details id="award"', 1)[1].split("</details>", 1)[0]
            self.assertEqual(len(re.findall(r"<li(?:\s|>)", honors)), 11)
            self.assertIn('<li id="award-ieee">', honors)
            self.assertIn('<li id="award-pnnl">PNNL Exceptional Contribution Award', honors)
            self.assertIn("/files/certificates/PES_Prize_Paper_Award_2026.jpg", honors)
            self.assertIn("/files/certificates/NAPS_2026_Oral_Award_Paper_266.pdf", honors)

        english_overview = english_home.split('id="overview"', 1)[1].split("</section>", 1)[0]
        chinese_overview = chinese_home.split('id="overview"', 1)[1].split("</section>", 1)[0]
        self.assertIn("two U.S. Department of Energy Laboratory Directed Research and Development (LDRD) projects", english_overview)
        self.assertIn("Chair of the IEEE Task Force", english_overview)
        self.assertIn("IEEE PES Education Committee", english_overview)
        self.assertIn("两项由美国能源部支持的实验室自主研究与开发", chinese_overview)
        self.assertIn("IEEE PES 教育委员会专家", chinese_overview)

        self.assertNotIn('href="/cv/"', english_home)
        self.assertNotIn('href="/zh/cv/"', chinese_home)
        for retired_page in (
            "cv/index.html",
            "zh/cv/index.html",
            "resume/index.html",
            "resume.html",
        ):
            self.assertFalse((self.site / retired_page).exists(), retired_page)
        self.assertTrue((self.root / "files/pdf/20250325_Faculty.pdf").is_file())


if __name__ == "__main__":
    unittest.main()
