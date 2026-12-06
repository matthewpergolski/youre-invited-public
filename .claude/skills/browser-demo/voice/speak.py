"""The voice of a demo's narration: words in, a sound file out, with models at fixed revisions.

The demo's helper runs this; nobody needs to type it. Three ways to run it, each through
`uv run --frozen --project <this folder> python speak.py ...`:

    --serve                     stay loaded: read one request for each line of standard input, answer with one line
    --fetch                     download the models at their fixed revisions, and nothing else (the set-up does this)
    --output_path <folder> --file_prefix <name>      speak the words on standard input, once

The words always come in on standard input, never as an argument: a command line can be read by other accounts.

The speech tool fetches its models from Hugging Face by name, which would take whatever is newest there.
This file makes every such fetch name the exact revision in `models.json`, and refuses a model that is not
listed there. With HF_HUB_OFFLINE=1 (the helper sets it for a demo) nothing is fetched at all.
"""

import contextlib
import json
import sys
from pathlib import Path

_MODELS = json.loads((Path(__file__).resolve().parent / "models.json").read_text(encoding="utf-8"))
MODEL = _MODELS["speaks"]
PINNED = dict(_MODELS["revisions"])


def revision_for(repo: str) -> str:
    """The one revision of this model that may be fetched. A model that is not listed is refused."""
    if repo not in PINNED:
        raise PermissionError(f"The voice asked for the model {repo!r}, which has no fixed revision in models.json. Nothing was fetched.")
    return PINNED[repo]


def pin(fetch):
    """Wrap one of Hugging Face's fetch functions so that it always names the fixed revision."""

    def pinned(repo_id=None, *args, **kwargs):
        repo = repo_id if repo_id is not None else kwargs.pop("repo_id")
        kwargs["revision"] = revision_for(repo)
        return fetch(repo, *args, **kwargs)

    return pinned


def pin_all() -> None:
    """Before the speech tool is loaded, so that it takes the pinned functions in place of the originals."""
    import huggingface_hub

    for name in ("snapshot_download", "hf_hub_download"):
        setattr(huggingface_hub, name, pin(getattr(huggingface_hub, name)))


def serve(requests, answers, make) -> None:
    """Answer each request line with one line. A request is {"id", "text", "output_path", "file_prefix"} as JSON.

    `make(text, output_path, file_prefix)` writes the sound. The answer carries the request's `id`. A fault in
    one request is that request's answer; the next request is still served.
    """
    for line in requests:
        if not line.strip():
            continue
        asked_id = None
        try:
            asked = json.loads(line)
            asked_id = asked.get("id") if isinstance(asked, dict) else None
            make(str(asked["text"]), str(asked["output_path"]), str(asked["file_prefix"]))
            answer = {"ok": True, "id": asked_id}
        except Exception as error:  # noqa: BLE001 - whatever went wrong is told to the one who asked, and the voice stays up
            answer = {"ok": False, "id": asked_id, "how": f"{type(error).__name__}: {error}"[:300]}
        answers.write(json.dumps(answer) + "\n")
        answers.flush()


def main() -> None:
    args = sys.argv[1:]
    pin_all()
    if args == ["--fetch"]:
        import huggingface_hub

        for repo in PINNED:
            print(f"{repo} at {PINNED[repo][:12]}: {huggingface_hub.snapshot_download(repo)}")
        return
    if args == ["--serve"]:
        answers = sys.stdout
        # The speech tool prints as it works. Its lines go to the error stream, so the answers stay one to a line.
        with contextlib.redirect_stdout(sys.stderr):
            from mlx_audio.tts.generate import generate_audio
            from mlx_audio.tts.utils import load_model

            model = load_model(model_path=MODEL)

            def make(text, output_path, file_prefix):
                generate_audio(text=text, model=model, output_path=output_path, file_prefix=file_prefix, audio_format="wav", join_audio=True, verbose=False)

            answers.write(json.dumps({"ok": True, "ready": MODEL}) + "\n")
            answers.flush()
            serve(sys.stdin, answers, make)
        return
    import runpy

    sys.argv = ["mlx_audio.tts.generate", "--model", MODEL, "--audio_format", "wav", "--join_audio", *args]
    runpy.run_module("mlx_audio.tts.generate", run_name="__main__")


if __name__ == "__main__":
    main()
