import concurrent.futures
import html
import json
import pathlib
import re
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
PUBLIC_ROOTS = [ROOT / "src/app", ROOT / "src/components"]
SKIP_PARTS = ("admin", "api", "manager", "zimmedar")
BAD_TOKENS = (
    "useState", "useEffect", "Promise", "===", "!==", "=>", "className", "const ",
    "function ", "return ", "window.", "localStorage", "Math.", "Date.", "Array.",
    "item.", "event.", "theme ===", "view ===", "mapRef", "inputRef", "loaded",
    "userChoice", "https://", "firebase", "Firebase", "process.", "pathname",
    "setState", "JSON.", "Intl.", "new Date", "crypto.", "document.", "location.",
    "selectedIndex", "target.", "result.", "response.", "error.", "setState",
)


def clean(value: str) -> str:
    value = html.unescape(value)
    value = re.sub(r"\s+", " ", value).strip()
    return value


def wanted(value: str) -> bool:
    if len(value) < 2 or len(value) > 5000:
        return False
    if not re.search(r"[A-Za-z]", value):
        return False
    if any(token in value for token in BAD_TOKENS):
        return False
    if value.startswith(("(", "[", ";", "{", "}", ", ", "return", "export", "import")):
        return False
    if re.match(r"^[\w$]+\s*[:=]", value):
        return False
    if "${" in value or "</" in value or "/>" in value:
        return False
    return True


def extract():
    found = set()
    for root in PUBLIC_ROOTS:
        for path in root.rglob("*"):
            if path.suffix not in (".tsx", ".ts"):
                continue
            if any(part in str(path) for part in SKIP_PARTS):
                continue
            source = path.read_text(errors="ignore")
            for match in re.finditer(r">([^<>{}]+)<", source):
                value = clean(match.group(1))
                if wanted(value):
                    found.add(value)
            for match in re.finditer(r'(?:placeholder|aria-label|title|label|eyebrow|description)="([^"]+)"', source):
                value = clean(match.group(1))
                if wanted(value):
                    found.add(value)
            for match in re.finditer(r'(?:title|text|label|description|eyebrow|placeholder|native):\s*"([^"]+)"', source):
                value = clean(match.group(1))
                if wanted(value):
                    found.add(value)
    # Core translation values and common dynamic labels.
    i18n = (ROOT / "src/lib/i18n.ts").read_text()
    en_block = i18n.split("en: {", 1)[1].split("ur: {", 1)[0]
    for match in re.finditer(r':\s*"((?:[^"\\]|\\.)*)"', en_block):
        value = clean(match.group(1))
        if wanted(value):
            found.add(value)
    found.update([
        "Today", "Tomorrow", "Sunrise", "Fajr", "Dhuhr", "Asr", "Maghrib", "Isha",
        "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
        "Next event", "No preference", "Not provided", "Not recorded", "Open", "View",
        "Read more", "Learn more", "Share", "Save", "Cancel", "Delete", "Edit",
        "Active", "Inactive", "Pending", "Verified", "Unverified", "Loading…",
        "Good morning", "Good evening", "Welcome", "Welcome back", "Visitor",
    ])
    return sorted(found)


def translate(text: str, target: str):
    url = "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=" + target + "&q=" + urllib.parse.quote(text)
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                data = json.loads(response.read().decode())
            if isinstance(data, list) and data and isinstance(data[0], str):
                return data[0]
            raise ValueError("Unexpected translation response")
        except Exception:
            if attempt == 3:
                return text
            time.sleep(0.6 * (attempt + 1))


def translate_batch(lines, target):
    # Batching keeps generation quick; fall back to one-by-one if a provider
    # changes line breaks or returns an unexpected number of segments.
    joined = "\n".join(lines)
    result = translate(joined, target)
    parts = result.split("\n")
    if len(parts) == len(lines):
        return [part.strip() for part in parts]
    return [translate(line, target).strip() for line in lines]


def main():
    phrases = extract()
    print(f"Extracted {len(phrases)} public strings")
    groups = []
    current = []
    size = 0
    for phrase in phrases:
        if current and size + len(phrase) > 2200:
            groups.append(current)
            current = []
            size = 0
        current.append(phrase)
        size += len(phrase) + 1
    if current:
        groups.append(current)

    output = {"ur": {}, "ar": {}}
    for target in ("ur", "ar"):
        print(f"Translating to {target} in {len(groups)} batches…")
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
            futures = {executor.submit(translate_batch, group, target): group for group in groups}
            for index, future in enumerate(concurrent.futures.as_completed(futures), 1):
                group = futures[future]
                try:
                    translated = future.result()
                except Exception:
                    translated = group
                for source, value in zip(group, translated):
                    output[target][source] = value
                if index % 10 == 0:
                    print(f"  {target}: {index}/{len(groups)} batches")
    destination = ROOT / "src/lib/runtime-translations.ts"
    destination.write_text(
        "/**\n"
        " * Complete visitor-interface phrase translations for Urdu and Arabic.\n"
        " * English source text remains the canonical fallback and default.\n"
        " * Generated from the public interface copy; review before deployment.\n"
        " */\n"
        "export const phraseTranslations: Record<\"ur\" | \"ar\", Record<string, string>> = "
        + json.dumps(output, ensure_ascii=False, indent=2)
        + ";\n"
    )
    print(f"Wrote {destination}")


if __name__ == "__main__":
    main()
