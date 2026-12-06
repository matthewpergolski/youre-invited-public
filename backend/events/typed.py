"""What a person typed, as text the database can hold."""


def text(value: str | None) -> str:
    """The words, with no sign that is not text: Postgres holds no NUL in text, and no person types one."""
    return (value or "").replace("\x00", "").strip()
