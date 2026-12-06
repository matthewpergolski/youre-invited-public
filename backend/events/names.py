"""A household's name, folded so that two spellings of it are one household."""

import unicodedata


def key(name: str) -> str:
    """ "Schröder", "Schroeder", and "schroder" give one key. A name with no letter or digit gives none."""
    text = unicodedata.normalize("NFKD", name.casefold())
    text = "".join(ch for ch in text if ch.isalnum())
    for pair, single in (("ae", "a"), ("oe", "o"), ("ue", "u")):
        text = text.replace(pair, single)
    return text
