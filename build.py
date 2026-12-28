"""Build The Ostrich Audit website. Needs only Python 3.

    python build.py                 writes the site to dist/
    python build.py --preview FILE  also packs every page into one HTML file to send to people

Where things live:
    content/home.html   the sales page
    content/site.json   launch switch, FAQs, legal page details
    content/availability.json   how many audits Alexis takes each month (Stripe counts the bookings)
    content/articles/   Insights articles (listed in content/articles.json)
    src/assets/         styles, scripts, fonts and pictures
"""

from argparse import ArgumentParser
from base64 import b64encode
from datetime import date
from html import escape, unescape
from pathlib import Path
from shutil import copytree, rmtree
import json
import re

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
A = "/assets"
SITE = json.loads((ROOT / "content/site.json").read_text(encoding="utf-8"))
ARTICLES = json.loads((ROOT / "content/articles.json").read_text(encoding="utf-8"))
SLOTS = json.loads((ROOT / "content/availability.json").read_text(encoding="utf-8"))
EMAIL = SITE["email"]

# Old web addresses and where they go now. build.py writes these into vercel.json.
REDIRECTS = (
    ("/learn-with-me", "/#audit"), ("/ostrich-hour", "/#audit"), ("/alexis", "/#about"), ("/faqs", "/#faqs"),
    ("/contact", "/#book"), ("/briefings", "/insights/"), ("/examples", "/#audit"),
    ("/learner-information-and-policies", "/terms-and-conditions/"),
    # Articles Alexis retired in December 2026 (destination to confirm with her)
    ("/insights/november-2026-medical-aesthetics-briefing", "/insights/"),
    ("/insights/october-2026-medical-aesthetics-briefing", "/insights/"),
    ("/insights/september-2026-medical-aesthetics-briefing", "/insights/"),
    ("/insights/when-did-everyone-in-aesthetics-start-looking-the-same", "/insights/"),
)

ICONS = {
    "Websites": '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M6.5 6.5h.01M9 6.5h.01"/>',
    "SEO & AI search": '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    "Social media": '<path d="M4 5h16v11H11l-4 4v-4H4z"/><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01"/>',
    "Paid advertising": '<path d="M4 10v4l3 .5L9 20h2.5L10.5 15 19 18V6L7 10z"/><path d="M21.5 10.5v3"/>',
    "Print & direct mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    "Radio & outdoor": '<rect x="3" y="9" width="18" height="11" rx="2"/><circle cx="8.5" cy="14.5" r="2.5"/><path d="M14.5 13h4M14.5 16.5h4M7 9l10-5"/>',
    "Events & networking": '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14.5h3"/>',
    "Referrals & partnerships": '<circle cx="8" cy="8" r="3.5"/><circle cx="17" cy="9.5" r="2.5"/><path d="M2 20c0-4 2.5-6 6-6s6 2 6 6M16.5 15c3.200 0 5 1.700 5 5"/>',
    "Email & CRM": '<circle cx="12" cy="12" r="4"/><path d="M16 8v5.5c0 3 4.5 2.5 4.5-1.5a8.5 8.5 0 1 0-3.5 6.900"/>',
    "AI & automation": '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M18.400 5.600l-2.200 2.200M7.800 16.200l-2.200 2.200"/>',
    "Agencies & suppliers": '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5h6v3M3 13h18"/>',
    "Your own time": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2.5"/>',
}


def e(v):
    return escape(str(v), quote=True)


def logo(home):
    """The full logo. On the home page its layers play the intro (see "Logo intro" in site.css), then the finished logo takes over."""
    layer = lambda n: f'<img src="{A}/logo/{n}.webp" alt="" width="678" height="620">'
    stage = f"""<span class="logo__stage" aria-hidden="true"><span class="logo__oval logo__oval--l">{layer('oval-left')}</span><span class="logo__oval logo__oval--r">{layer('oval-right')}</span>
<span class="logo__hole"><span class="logo__bird">{layer('bird')}<span class="logo__lid">{layer('lid')}</span><span class="logo__pupil">{layer('pupil')}</span></span></span>
<span class="logo__band"></span><span class="logo__word">{layer('word')}</span>
<svg class="logo__sand" viewBox="0 0 200 60" preserveAspectRatio="none"><path fill="#e3c08f" d="M0 60C22 40 40 22 66 16c14-3 20 4 34 4s22-9 38-4c24 8 40 26 62 44z"/><path fill="#cfa36d" opacity=".55" d="M0 60c30-16 52-22 84-20s70 0 116 20z"/></svg></span><canvas class="logo__grains" width="640" height="560" aria-hidden="true"></canvas>""" if home else ""
    return f"""<a class="logo" href="{'#top' if home else '/'}"{' data-intro' if home else ''}><img class="logo__full" src="{A}/logo/full.webp" alt="Octavia’s Revenge home" width="678" height="620">{stage}</a>"""


# The rolling dune along the top of each home page section. site.js moves it with the scroll.
DUNE = '<div class="dune" data-dune aria-hidden="true"><svg viewBox="0 0 1200 120" preserveAspectRatio="none"><path class="dune__back" d="M0 121V70C200 20 380 30 600 62s420 34 600-14v73z"/><path class="dune__front" d="M0 121V88C220 40 420 50 640 78s400 20 560-22v65z"/></svg></div>'


def shell(path, title, description, body, index=True):
    home = path == "/"
    to = (lambda anchor: "#" + anchor) if home else (lambda anchor: "/#" + anchor)
    book = to("book")
    robots = "" if index and not SITE["preview"] else '<meta name="robots" content="noindex,nofollow">'
    canonical = "" if SITE["preview"] else f'<link rel="canonical" href="{SITE["domain"]}{path}">'
    share = SITE["domain"] + A + "/share.png"
    buybar = f"""<div class="buybar" inert><div class="wrap buybar__in"><p><span>The Ostrich Audit</span><span class="wide">Independent Marketing ROI Review</span><span>£750</span></p>
<a class="btn btn--coral btn--small" href="{book}">Book Your Slot</a></div></div>""" if home else ""
    return f"""<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{robots}<title>{e(title)} | Octavia’s Revenge</title>
<meta name="description" content="{e(description)}">
{canonical}
<meta property="og:type" content="website"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(description)}"><meta property="og:image" content="{share}">
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#2F1847">
<link rel="icon" href="{A}/favicon-48.png"><link rel="apple-touch-icon" href="{A}/apple-touch-icon.png">
<link rel="preload" href="{A}/fonts/instrument-serif-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{A}/site.css">
<script>document.documentElement.classList.add('js')</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="head"><div class="wrap head__in">
  {logo(home)}
  <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button>
  <nav class="nav" id="site-nav" aria-label="Main"><a href="{to('audit')}">The Audit</a><a href="{to('how')}">How it works</a><a href="{to('about')}">About</a><a href="{to('insights') if home else '/insights/'}">Insights</a><a href="{to('faqs')}">FAQs</a><a class="btn btn--small" href="{book}">Book £750</a></nav>
</div></header>
<main id="main" tabindex="-1">{body}</main>
<footer class="foot">{DUNE if home else ""}<div class="wrap foot__in">
  <div><p>Octavia’s Revenge © <span data-year>{date.today().year}</span></p><p><a href="mailto:{EMAIL}">{EMAIL}</a></p><p>Registered in England and Wales · Company No. 16566655</p><p>Registered office: 167–169 Great Portland Street, 5th Floor, London, W1W 5PF</p></div>
  <nav class="foot__links" aria-label="Footer"><a href="/privacy-policy/">Privacy Policy</a><a href="/cookie-policy/">Cookie Policy</a><a href="/terms-and-conditions/">Terms &amp; Conditions</a><a href="/insights/">Insights</a></nav>
</div></footer>
{buybar}
<!--scripts--><script src="{A}/calculator.js"></script><script src="{A}/availability.js"></script><script src="{A}/site.js"></script>
</body>
</html>
"""


def home():
    channels = "<ul>" + "".join(
        f'<li><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[c]}</svg>{e(c)}</li>' for c in SITE["channels"]) + "</ul>"
    # Every answer is plain text on the page (no accordions), so search engines and AI tools read it all.
    faqs = '<div class="faqs__groups">' + "".join(
        f'<div class="faqs__group"><h3>{e(g["group"])}</h3><div class="faqs__list">'
        + "".join(f"<div><h4>{e(q)}</h4><p>{a}</p></div>" for q, a in g["items"]) + "</div></div>"
        for g in SITE["faqs"]) + "</div>"
    latest = "".join(
        f'<li><img src="{A}/{e(a["image"])}" alt="" width="{a["imageWidth"]}" height="{a["imageHeight"]}" loading="lazy">'
        f'<p>{e(a["dateLabel"])}</p><h3><a href="/insights/{e(a["slug"])}/">{e(a["title"])}</a></h3></li>' for a in ARTICLES[:3])
    insight = f"""<section class="section section--lilac" id="insights" aria-labelledby="insights-title"><div class="wrap">
<div class="insights__head"><h2 id="insights-title">Insights</h2><a class="btn" href="/insights/">Read all {len(ARTICLES)} articles</a></div><ul class="posts posts--home">{latest}</ul></div></section>"""
    # Dummy review while Balancio's real one is on its way. Labelled so nobody can mistake it for a real testimonial.
    waiting = """      <li><figure class="is-placeholder"><blockquote><p>[Placeholder. Balancio’s review goes here, in their own words, about two or three lines long like the others.]</p></blockquote><figcaption><img class="face face--logo" src="/assets/trust/balancio.webp" alt="" width="84" height="84" loading="lazy"><span><b>Balancio</b>Review to follow</span></figcaption></figure></li>
""" if SITE["placeholder_review"] else ""
    html = (ROOT / "content/home.html").read_text(encoding="utf-8")
    html = re.sub(r"^<!--.*?-->", "", html, flags=re.S)
    for token, value in (("BOOK", "#book"), ("A", A), ("CHANNELS", channels), ("FAQS", faqs), ("INSIGHTS", insight), ("PLACEHOLDER", waiting)):
        html = html.replace("{{" + token + "}}", value)
    html = re.sub(r'(<section class="(?:section|creds|final)[^>]*>)', lambda m: m.group(1) + DUNE, html)
    slots = {k: SLOTS[k] for k in ("default_slots", "months")}
    live = ' data-live' if SITE["live_slots"] else ""  # the one-file preview always shows the sample numbers
    return html + facts() + f'<script type="application/json" id="slots-data"{live}>{json.dumps(slots)}</script>'


def facts():
    """Structured data: the business, the audit and the FAQs, in the form search engines and AI tools look for."""
    plain = lambda t: unescape(re.sub(r"<[^>]+>", "", t))
    url = SITE["domain"] + "/"
    graph = [
        {"@type": "ProfessionalService", "@id": url + "#business", "name": "Octavia’s Revenge", "legalName": "Octavia’s Revenge Ltd", "url": url,
         "email": EMAIL, "telephone": "+447904945899", "image": SITE["domain"] + A + "/share.png", "priceRange": "£750",
         "founder": {"@type": "Person", "name": "Alexis Drake", "jobTitle": "Chartered Marketer"},
         "address": {"@type": "PostalAddress", "streetAddress": "167–169 Great Portland Street, 5th Floor", "addressLocality": "London", "postalCode": "W1W 5PF", "addressCountry": "GB"}},
        {"@type": "Service", "name": "The Ostrich Audit", "serviceType": "Independent marketing ROI review", "provider": {"@id": url + "#business"},
         "description": "An independent assessment of your marketing activity, expenditure and effectiveness.",
         "offers": {"@type": "Offer", "price": "750", "priceCurrency": "GBP", "url": url + "#book"}},
        {"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": plain(a)}} for g in SITE["faqs"] for q, a in g["items"]]},
    ]
    return '<script type="application/ld+json">' + json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False).replace("</", "<\\/") + "</script>"


def insights():
    cards = "".join(
        f'<li><img src="{A}/{e(a["image"])}" alt="" width="{a["imageWidth"]}" height="{a["imageHeight"]}" loading="lazy">'
        f'<p>{e(a["dateLabel"])}</p><h2><a href="/insights/{e(a["slug"])}/">{e(a["title"])}</a></h2></li>' for a in ARTICLES)
    return f'<div class="wrap"><header class="page-head"><h1>Insights</h1></header><ul class="posts">{cards}</ul></div>'


def article(a):
    body = (ROOT / "content" / a["body"]).read_text(encoding="utf-8")
    cap = f'<figcaption>{e(a["caption"])}</figcaption>' if a["caption"] else ""
    return f"""<article class="narrow"><header class="page-head"><a class="back" href="/insights/">All insights</a><h1>{e(a['title'])}</h1><p class="lede">{e(a['description'])}</p><p class="fine">Alexis Drake, <time datetime="{e(a['date'])}">{e(a['dateLabel'])}</time></p></header>
<div class="prose"><figure><img src="{A}/{e(a['image'])}" alt="{e(a['imageAlt'])}" width="{a['imageWidth']}" height="{a['imageHeight']}">{cap}</figure>{body}
<aside class="nudge"><h2>Before you spend another penny on marketing…</h2><p>Find out what deserves your money. And what doesn’t.</p><a class="btn" href="/#audit">See The Ostrich Audit</a></aside></div></article>"""


def policy(p):
    body = (ROOT / f"content/policies/{p['slug']}.html").read_text(encoding="utf-8")
    note = f'<p class="note"><b>For Alexis to review before launch.</b> {e(p["note"])}</p>' if SITE["preview"] else ""
    return f'<div class="narrow"><header class="page-head"><h1>{e(p["title"])}</h1><p class="fine">Last updated: {e(p["updated"])}</p></header><div class="prose">{note}{body}</div></div>'


def pages():
    yield "/", "The Ostrich Audit: independent marketing scrutiny", "Find out what deserves your marketing money, and what doesn’t. An independent review of your marketing for a one-off £750.", home(), True
    yield "/insights/", "Insights", "Articles by Alexis Drake on marketing, spending and small business.", insights(), True
    for a in ARTICLES:
        yield f"/insights/{a['slug']}/", a["title"], a["description"], article(a), True
    for p in SITE["policies"]:
        yield f"/{p['slug']}/", p["title"], p["title"] + " for Octavia’s Revenge Ltd.", policy(p), True
    yield "/book/", "Book The Ostrich Audit", "Book The Ostrich Audit.", f"""<div class="wrap holding"><p class="label">The Ostrich Audit, £750</p><h1>Online booking opens shortly</h1><p>Email me to reserve an audit slot and I’ll send you the payment details.</p><a class="btn" href="mailto:{EMAIL}?subject=Booking%20The%20Ostrich%20Audit">Email {EMAIL}</a></div>""", False
    yield "/booked/", "You’ve booked The Ostrich Audit", "Booking confirmation.", f"""<div class="wrap holding" data-booked>
<div data-state="checking"><h1>Checking your booking…</h1><p>This takes a moment.</p></div>
<div data-state="paid" hidden><h1>Congratulations. Your head is officially out of the sand.</h1><p class="lede">You’ve booked The Ostrich Audit<span data-month></span>. Check your inbox for your payment confirmation. I’ll be in touch within two working days with your questionnaire, information checklist and next steps.</p><p>Questions? <a href="mailto:{EMAIL}">{EMAIL}</a></p></div>
<div data-state="processing" hidden><h1>Your payment is being processed</h1><p class="lede">Your payment provider hasn’t confirmed it yet. You’ll get an email from Stripe once it goes through, and I’ll be in touch then.</p><p>Questions? <a href="mailto:{EMAIL}">{EMAIL}</a></p></div>
<div data-state="unknown" hidden><h1>We couldn’t confirm a booking</h1><p class="lede">If you’ve just paid, please check your email for a receipt from Stripe, or contact me and I’ll check for you.</p><a class="btn" href="mailto:{EMAIL}?subject=My%20Ostrich%20Audit%20booking">Email {EMAIL}</a></div>
<noscript><p>Please check your email for your receipt from Stripe, or contact <a href="mailto:{EMAIL}">{EMAIL}</a>.</p></noscript>
</div>""", False

def build():
    if DIST.exists():  # empty it rather than delete it, so an open terminal or server inside it can't block the build
        for item in DIST.iterdir():
            rmtree(item) if item.is_dir() else item.unlink()
    copytree(ROOT / "src/assets", DIST / "assets")
    listed = []
    for path, title, description, body, index in pages():
        out = DIST / path.strip("/") / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(shell(path, title, description, body, index), encoding="utf-8")
        if index:
            listed.append(path)
    lost = f'<div class="wrap holding"><h1>Nothing here but sand.</h1><p>That page has moved or never existed.</p><a class="btn" href="/">Back to the homepage</a></div>'
    (DIST / "404.html").write_text(shell("/404", "Page not found", "Page not found.", lost, False), encoding="utf-8")
    vercel = {
        "$schema": "https://openapi.vercel.sh/vercel.json",
        "buildCommand": "python3 build.py", "outputDirectory": "dist",
        "functions": {"api/*.mjs": {"includeFiles": "content/availability.json"}},
        "redirects": [{"source": s, "destination": b, "permanent": True} for a, b in REDIRECTS for s in (a, a + "/")],
        "headers": [{"source": "/(.*)", "headers": [
            {"key": "X-Content-Type-Options", "value": "nosniff"},
            {"key": "Referrer-Policy", "value": "strict-origin-when-cross-origin"},
            {"key": "X-Frame-Options", "value": "DENY"}]}],
    }
    (ROOT / "vercel.json").write_text(json.dumps(vercel, indent=2) + "\n", encoding="utf-8")
    if SITE["preview"]:
        (DIST / "robots.txt").write_text("User-agent: *\nDisallow: /\n", encoding="utf-8")
    else:
        (DIST / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE['domain']}/sitemap.xml\n", encoding="utf-8")
        urls = "".join(f"<url><loc>{SITE['domain']}{p}</loc></url>" for p in listed)
        (DIST / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>', encoding="utf-8")
    print(f"Built {len(list(DIST.rglob('index.html')))} pages into {DIST}")


# ---- One-file preview ------------------------------------------------------

MIME = {".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2"}


def data_uri(path):
    return f"data:{MIME[path.suffix]};base64,{b64encode(path.read_bytes()).decode()}"


ROUTER = r"""
const host = document.getElementById('preview'), pics = JSON.parse(document.getElementById('pics').textContent);
const pages = new Map([...document.querySelectorAll('template[data-route]')].map((t) => [t.dataset.route, t]));
let current = null;
function go() {
  const hash = location.hash;
  const inPage = hash && !hash.startsWith('#/');
  if (inPage && current && document.getElementById(hash.slice(1))) return;
  const [route, anchor] = inPage ? ['/', hash.slice(1)] : (hash.slice(1) || '/').split('#');
  const page = pages.get(route) || pages.get('/');
  if (page !== current) {
    const first = !current;
    current = page;
    host.replaceChildren(page.content.cloneNode(true));
    host.querySelectorAll('[data-pic]').forEach((i) => { i.src = pics[i.dataset.pic]; });
    document.title = page.dataset.title;
    window.initSite();
    if (!first) host.querySelector('main').focus({ preventScroll: true });
  }
  const t = anchor && document.getElementById(anchor);
  if (t) t.scrollIntoView(); else scrollTo({ top: 0, behavior: 'instant' });
}
addEventListener('hashchange', go);
go();
"""


def pack(out):
    pics, templates = {}, []

    def picture(m):
        pics.setdefault(m.group(1), data_uri(DIST / "assets" / m.group(1)))
        return f'data-pic="{m.group(1)}"'

    for f in sorted(DIST.rglob("index.html")):
        rel = f.parent.relative_to(DIST).as_posix()
        route = "/" if rel == "." else f"/{rel}/"
        html = f.read_text(encoding="utf-8")
        title = re.search(r"<title>(.*?)</title>", html).group(1)
        body = html[html.index("<body>") + 6:html.index("<!--scripts-->")]
        body = re.sub(rf'src="{A}/([^"]+)"', picture, body)
        body = re.sub(r'href="(/[^"]*)"', r'href="#\1"', body).replace(" data-live", "")
        templates.append(f'<template data-route="{route}" data-title="{title}">{body}</template>')
    css = re.sub(r'url\("(fonts/[^"]+)"\)', lambda m: f'url("{data_uri(DIST / "assets" / m.group(1))}")',
                 (DIST / "assets/site.css").read_text(encoding="utf-8"))
    js = "".join((DIST / f"assets/{n}.js").read_text(encoding="utf-8") + "\n" for n in ("calculator", "availability", "site"))
    out.write_text(f"""<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>The Ostrich Audit preview</title><link rel="icon" href="{data_uri(DIST / 'assets/favicon-48.png')}">
<style>{css}</style><script>document.documentElement.classList.add('js');window.PREVIEW_BUNDLE=true</script></head><body><div id="preview"><noscript>Please open this file in a web browser such as Chrome, Edge or Safari.</noscript></div>
{''.join(templates)}<script type="application/json" id="pics">{json.dumps(pics)}</script><script>{js}</script><script>{ROUTER}</script></body></html>""", encoding="utf-8")
    print(f"Packed {len(templates)} pages into {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    ap = ArgumentParser(description=__doc__)
    ap.add_argument("--preview", type=Path)
    args = ap.parse_args()
    build()
    if args.preview:
        pack(args.preview)
