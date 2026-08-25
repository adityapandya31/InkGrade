"""
Wraps ocr_prototype/transcribe.py so the backend can call the same,
already-tested transcription code without duplicating it.

This sys.path insertion is a pragmatic shortcut, not a long-term
pattern -- ocr_prototype/ was built and validated as a standalone
script first (see its README and your own CER results), and this
reuses it as-is rather than turning it into a proper installable
package under time pressure. If this project grows past a semester
deliverable, promoting ocr_prototype/ into a real package would be the
natural cleanup.
"""
import sys
from pathlib import Path

_OCR_DIR = Path(__file__).resolve().parents[2] / "ocr_prototype"
if str(_OCR_DIR) not in sys.path:
    sys.path.insert(0, str(_OCR_DIR))

_model = None
_processor = None
_transcribe_fn = None


def _get_model():
    """Loads the VLM once per process and reuses it for every call.
    Loading takes seconds to tens of seconds -- doing it per-request
    would make every image transcription painfully slow.

    The import of transcribe.py (and therefore torch/transformers) is
    deferred to first call, not module load time. That means starting
    the backend doesn't require the ML stack installed unless /process
    actually gets hit -- you can keep testing auth/exams/papers without
    it."""
    global _model, _processor, _transcribe_fn
    if _model is None:
        from transcribe import load_model, transcribe_handwriting
        _transcribe_fn = transcribe_handwriting
        _model, _processor = load_model()
    return _model, _processor


def transcribe(image_path: str) -> str:
    """Transcribes one cropped answer image. Raises whatever
    transcribe_handwriting raises -- callers (see the process-exam
    endpoint) are expected to catch and record failures per-segment
    rather than let one bad image kill a whole batch."""
    model, processor = _get_model()
    return _transcribe_fn(Path(image_path), model, processor)
