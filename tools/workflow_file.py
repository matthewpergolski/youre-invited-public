"""Read a GitHub Actions workflow file, and work out its expressions, with no YAML package.

`read` takes the part of YAML these workflows use: block mappings and lists, one-line `[a, b]` lists,
quoted and plain scalars, `|` and `>` blocks, and comments. Every scalar stays a string. It stops with
`ValueError` on anything else (anchors, `{...}`, a scalar over several lines, a `---` line, a tab in the indent,
text after the top node, a backslash escape, `: ` in a plain value, a `>` block that keeps a line break), so it never
guesses.

`evaluate` works out a `${{ }}` expression the way GitHub does: `||` and `&&` give an operand, not a
bool; `==` ignores case between strings and turns other mixed types into numbers (null and false are 0).
`job_runs` adds the `success() &&` that GitHub puts before a job's `if` with no status function, and
`fill` works out a field such as a concurrency group, where `${{ }}` parts sit inside plain text.
"""

from __future__ import annotations

import math
import re

KEY = re.compile(r"([\w-]+):(?: +(.*))?$")


def read(text: str) -> dict:
    lines = text.splitlines()
    at = [0]

    def skip() -> None:
        while at[0] < len(lines) and (not lines[at[0]].strip() or lines[at[0]].lstrip().startswith("#")):
            at[0] += 1
        if at[0] < len(lines) and lines[at[0]].lstrip(" ").startswith("\t"):
            raise ValueError(f"line {at[0] + 1}: a tab in the indent")

    def item() -> bool:
        line = lines[at[0]].strip()
        return line == "-" or line.startswith("- ")

    def indent() -> int:
        line = lines[at[0]]
        return len(line) - len(line.lstrip(" "))

    def node(parent: int):
        skip()
        if at[0] == len(lines):
            return None
        here = indent()
        is_list = item()
        if here < parent or (here == parent and not is_list):
            return None
        return sequence(here) if is_list else mapping(here)

    def mapping(here: int) -> dict:
        out: dict = {}
        while True:
            skip()
            if at[0] == len(lines) or indent() < here or item():
                return out
            if indent() > here:
                raise ValueError(f"line {at[0] + 1}: unexpected indent")
            found = KEY.match(lines[at[0]].strip())
            if not found or found[1] in out:
                raise ValueError(f"line {at[0] + 1}: not a new `key: value`")
            at[0] += 1
            value = found[2] or ""
            if not value or value.startswith("#"):
                out[found[1]] = node(here)
            elif value[0] in "|>":
                out[found[1]] = block(here, value)
            else:
                out[found[1]] = scalar(value, at[0])

    def sequence(here: int) -> list:
        out = []
        while True:
            skip()
            if at[0] == len(lines) or indent() != here or not item():
                return out
            rest = lines[at[0]].strip()[1:].lstrip()
            if not rest:
                at[0] += 1
                out.append(node(here))
            elif KEY.match(rest):
                # `- key: value` opens a mapping whose keys line up with that first key.
                lines[at[0]] = " " * (len(lines[at[0]]) - len(rest)) + rest
                out.append(mapping(indent()))
            else:
                at[0] += 1
                out.append(scalar(rest, at[0]))

    def block(here: int, style: str) -> str:
        if style not in ("|", "|-", ">", ">-"):
            raise ValueError(f"line {at[0]}: block style {style!r}")
        body = []
        while at[0] < len(lines) and (not lines[at[0]].strip() or indent() > here):
            body.append(lines[at[0]])
            at[0] += 1
        while body and not body[-1].strip():
            body.pop()
        cut = min((len(line) - len(line.lstrip(" ")) for line in body if line.strip()), default=0)
        body = [line[cut:] for line in body]
        if style[0] == ">" and any(not line.strip() or line[0] == " " for line in body):
            raise ValueError(f"line {at[0]}: a `>` block with a blank or a deeper line keeps a line break")
        text = "\n".join(body) if style[0] == "|" else re.sub(r"(?<!\n)\n(?!\n)", " ", "\n".join(body))
        return text if style.endswith("-") else text + "\n"

    top = node(-1) or {}
    skip()
    if at[0] < len(lines):
        raise ValueError(f"line {at[0] + 1}: text after the top node")
    return top


def scalar(value: str, line: int = 0):
    value = value.strip()
    if value.startswith("["):
        whole = re.fullmatch(r"""\[((?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\]"'])*)\]\s*(?:#.*)?""", value)
        if not whole:
            raise ValueError(f"line {line}: a `[` list over several lines, or text after it")
        inner = whole[1].strip()
        return [scalar(part, line) for part in re.findall(r"""\s*("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,]+)\s*(?:,|$)""", inner)] if inner else []
    if value[:1] in "{&*!":
        raise ValueError(f"line {line}: {value[:1]!r} is not read here")
    quoted = re.match(r"""("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')\s*(#.*)?$""", value)
    if quoted:
        inner = quoted[1][1:-1]
        if quoted[1][0] == '"' and re.search(r'\\[^"\\]', inner):
            raise ValueError(f"line {line}: a `\\` escape is not read here")
        return inner.replace("''", "'") if quoted[1][0] == "'" else re.sub(r"\\(.)", r"\1", inner)
    if value[:1] in "'\"":
        raise ValueError(f"line {line}: text after a quoted value")
    plain = re.split(r"\s+#", value, maxsplit=1)[0].strip()
    if re.search(r":(\s|$)", plain):
        raise ValueError(f"line {line}: `: ` inside a plain value")
    return plain


def as_list(value) -> list:
    """A key that takes one item or a list of them (`needs`, `types`, `on`)."""
    if value is None:
        return []
    if isinstance(value, dict):
        return list(value)
    return value if isinstance(value, list) else [value]


TOKEN = re.compile(r"\s*(?:(\|\||&&|==|!=|!|\(|\)|,|\.)|('(?:[^']|'')*')|(\d+(?:\.\d+)?)|([A-Za-z_][\w-]*))")
STATUS = ("success", "always", "failure", "cancelled")


def unwrap(text: str) -> str:
    """The expression inside one `${{ }}` that holds the whole text; the text itself when there is none."""
    found = re.fullmatch(r"\s*\$\{\{(.*)\}\}\s*", text, re.DOTALL)
    return found[1] if found and "${{" not in found[1] else text


def tokens(expression: str) -> list[tuple[str, str]]:
    text = unwrap(expression)
    out, at = [], 0
    while text[at:].strip():
        found = TOKEN.match(text, at)
        if not found:
            raise ValueError(f"cannot read {text[at:]!r} in {expression!r}")
        kind = ("op", "str", "num", "name")[next(i for i in range(4) if found[i + 1] is not None)]
        out.append((kind, found[found.lastindex]))
        at = found.end()
    return out


def number(value) -> float:
    if value is None:
        return 0.0
    if isinstance(value, (bool, int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value.strip() or 0)
        except ValueError:
            return math.nan
    return math.nan


def truthy(value) -> bool:
    return value not in (None, False, "") and not (isinstance(value, (int, float)) and (value == 0 or math.isnan(value)))


def equal(a, b) -> bool:
    if isinstance(a, str) and isinstance(b, str):
        return a.lower() == b.lower()
    if type(a) is type(b) and isinstance(a, (dict, list)):
        return a is b
    return number(a) == number(b)


def text_of(value) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return str(value).lower()
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def evaluate(expression: str, context: dict):
    """The value of a `${{ }}` expression (with or without the braces) in a context of nested dicts."""
    items = tokens(expression)
    at = [0]
    needs = context.get("needs") or {}

    def peek(*ops: str) -> bool:
        return at[0] < len(items) and items[at[0]][0] == "op" and items[at[0]][1] in ops

    def take(op: str) -> None:
        if not peek(op):
            raise ValueError(f"expected {op!r} in {expression!r}")
        at[0] += 1

    def either():
        value = both()
        while peek("||"):
            at[0] += 1
            right = both()
            value = value if truthy(value) else right
        return value

    def both():
        value = compare()
        while peek("&&"):
            at[0] += 1
            right = compare()
            value = right if truthy(value) else value
        return value

    def compare():
        value = unary()
        while peek("==", "!="):
            op = items[at[0]][1]
            at[0] += 1
            same = equal(value, unary())
            value = same if op == "==" else not same
        return value

    def unary():
        if peek("!"):
            at[0] += 1
            return not truthy(unary())
        return primary()

    def primary():
        if peek("("):
            at[0] += 1
            value = either()
            take(")")
            return value
        if at[0] == len(items):
            raise ValueError(f"{expression!r} ends too soon")
        kind, word = items[at[0]]
        at[0] += 1
        if kind == "str":
            return word[1:-1].replace("''", "'")
        if kind == "num":
            return float(word)
        if kind != "name":
            raise ValueError(f"unexpected {word!r} in {expression!r}")
        if word in ("true", "false", "null"):
            return {"true": True, "false": False, "null": None}[word]
        if peek("("):
            at[0] += 1
            args = []
            while not peek(")"):
                args.append(either())
                if not peek(")"):
                    take(",")
            take(")")
            return call(word, args)
        value = context.get(word)
        while peek("."):
            at[0] += 1
            value = value.get(items[at[0]][1]) if isinstance(value, dict) else None
            at[0] += 1
        return value

    def call(name: str, args: list):
        results = [job.get("result") for job in needs.values()]
        if name == "success":
            return all(result == "success" for result in results)
        if name == "always":
            return True
        if name == "failure":
            return any(result == "failure" for result in results)
        if name == "cancelled":
            return bool(context.get("cancelled"))
        if name == "format":
            return re.sub(r"\{\{|\}\}|\{(\d+)\}|[{}]", lambda found: braces(found, args), args[0])
        raise ValueError(f"function {name}() is not read here")

    value = either()
    if at[0] != len(items):
        raise ValueError(f"{expression!r} has more after its end")
    return value


def braces(found: re.Match, args: list) -> str:
    """One part of a `format()` string: `{{` and `}}` are literal braces, and `{N}` is argument N."""
    if found[0] in ("{{", "}}"):
        return found[0][0]
    if found[1] is None or int(found[1]) + 1 >= len(args):
        raise ValueError(f"format() cannot read {found[0]!r} in {args[0]!r}")
    return text_of(args[int(found[1]) + 1])


def job_runs(condition: str | None, context: dict) -> bool:
    """Whether a job (or a step) with this `if` runs. With no status function, GitHub reads it as `success() && (...)`."""
    if not condition:
        condition = "success()"
    if not any(kind == "name" and word in STATUS for kind, word in tokens(condition)):
        condition = f"success() && ({unwrap(condition)})"
    return truthy(evaluate(condition, context))


def fill(text: str, context: dict):
    """A field that is not an `if`: each `${{ }}` in it is replaced by its value. A field that is one `${{ }}` gives the value itself."""
    if text in ("true", "false"):
        return text == "true"
    if unwrap(text) != text:
        return evaluate(text, context)
    return re.sub(r"\$\{\{(.*?)\}\}", lambda found: text_of(evaluate(found[1], context)), text)
