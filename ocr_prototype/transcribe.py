"""
OCR prototype: a standalone script to answer one question before we build
anything else on top of it -- is a vision-language model actually good
enough at reading messy handwritten exam answers to be useful?

This is deliberately NOT wired into the FastAPI backend. Building the
segmentation stage and the AnswerSegment pipeline around a transcription
model that turns out to be inaccurate would be wasted work. Run this
against a handful of real handwriting samples first; the CER (character
error rate) numbers tell you whether to proceed as-is, tune the prompt,
or invest in fine-tuning before building further.

Usage:
    # Transcribe one or more cropped answer images
    python transcribe.py answer1.jpg answer2.jpg

    # Transcribe AND score against hand-typed ground truth.
    # Put "answer1.jpg" and "answer1.txt" (the correct transcription)
    # in the same folder -- see samples/ for the expected layout.
    python transcribe.py --eval samples/
"""
import argparse
import re
import sys
from pathlib import Path
from typing import Optional

import torch
from transformers import Qwen2VLForConditionalGeneration, AutoProcessor
from qwen_vl_utils import process_vision_info

MODEL_ID = "Qwen/Qwen2-VL-2B-Instruct"  # small enough for a single consumer GPU

TRANSCRIPTION_PROMPT = (
    "Transcribe the handwritten text in this image exactly as written. "
    "Preserve mathematical notation, symbols, and line breaks where they "
    "appear meaningful. Output only the transcription -- no commentary, "
    "no markdown, no explanation."
)


def get_device_and_dtype() -> tuple:
    """Picks the best backend available: CUDA (NVIDIA GPUs) > MPS (Apple
    Silicon) > CPU. bfloat16 is used on CUDA where it's well supported;
    MPS's bfloat16 support is inconsistent across ops, so float16 is used
    there instead. CPU falls back to float32 -- half precision usually
    isn't faster there anyway."""
    if torch.cuda.is_available():
        return "cuda", torch.bfloat16
    if torch.backends.mps.is_available():
        return "mps", torch.float16
    return "cpu", torch.float32


def load_model(model_id: str = MODEL_ID, device: Optional[str] = None):
    """Loads the model + processor once. Reuse across every image --
    loading takes seconds to tens of seconds; each transcription is
    comparatively fast once the model is resident in memory."""
    if device is None:
        device, dtype = get_device_and_dtype()
    else:
        dtype = torch.bfloat16 if device == "cuda" else torch.float16 if device == "mps" else torch.float32

    print(f"Using device: {device} ({dtype})", file=sys.stderr)

    processor = AutoProcessor.from_pretrained(model_id)
    model = Qwen2VLForConditionalGeneration.from_pretrained(
        model_id,
        torch_dtype=dtype,
    ).to(device)
    return model, processor


def transcribe_handwriting(image_path: Path, model, processor) -> str:
    """Runs one image through the VLM and returns the transcribed text."""
    messages = [
        {
            "role": "user",
            "content": [
                {"type": "image", "image": str(image_path)},
                {"type": "text", "text": TRANSCRIPTION_PROMPT},
            ],
        }
    ]

    prompt = processor.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    image_inputs, video_inputs = process_vision_info(messages)

    inputs = processor(
        text=[prompt],
        images=image_inputs,
        videos=video_inputs,
        padding=True,
        return_tensors="pt",
    ).to(model.device)

    with torch.no_grad():
        generated_ids = model.generate(**inputs, max_new_tokens=512)

    # The model returns prompt tokens + generated tokens concatenated --
    # slice off the prompt so we're left with just the new text.
    new_tokens = [out[len(inp):] for inp, out in zip(inputs.input_ids, generated_ids)]
    decoded = processor.batch_decode(
        new_tokens, skip_special_tokens=True, clean_up_tokenization_spaces=False
    )
    return decoded[0].strip()


# ---- Evaluation: character error rate against hand-typed ground truth ------

def levenshtein(a: str, b: str) -> int:
    """Edit distance via dynamic programming. Implemented directly rather
    than pulling in a library (e.g. jiwer) -- it's ~15 lines and this is
    the only metric this script needs."""
    if len(a) < len(b):
        return levenshtein(b, a)
    if len(b) == 0:
        return len(a)

    previous_row = list(range(len(b) + 1))
    for i, char_a in enumerate(a):
        current_row = [i + 1]
        for j, char_b in enumerate(b):
            insertion = previous_row[j + 1] + 1
            deletion = current_row[j] + 1
            substitution = previous_row[j] + (char_a != char_b)
            current_row.append(min(insertion, deletion, substitution))
        previous_row = current_row
    return previous_row[-1]


def character_error_rate(hypothesis: str, reference: str) -> float:
    """CER = edit distance / reference length. 0.0 is a perfect
    transcription; 1.0 means it's about as wrong as it can be."""
    if len(reference) == 0:
        return 0.0 if len(hypothesis) == 0 else 1.0
    return levenshtein(hypothesis, reference) / len(reference)


def normalize_whitespace(text: str) -> str:
    """Collapses all whitespace (spaces, tabs, newlines) into single
    spaces and trims the ends. Raw CER penalizes a newline in the image
    that got typed as a space in your ground truth .txt file -- that's a
    layout difference, not a transcription error, and it doesn't affect
    the grading agent downstream (which reads meaning, not line breaks).
    Comparing normalized text isolates genuine content errors from that
    noise."""
    return re.sub(r"\s+", " ", text).strip()


def run_eval(sample_dir: Path, model, processor) -> None:
    """Transcribes every image in sample_dir with a matching .txt ground
    truth file next to it, and reports per-sample and average CER."""
    image_paths = sorted(
        p for p in sample_dir.iterdir() if p.suffix.lower() in {".png", ".jpg", ".jpeg"}
    )
    if not image_paths:
        print(f"No images found in {sample_dir}")
        return

    raw_cers: list[float] = []
    normalized_cers: list[float] = []
    for image_path in image_paths:
        ground_truth_path = image_path.with_suffix(".txt")
        if not ground_truth_path.exists():
            print(f"[skip] {image_path.name}: no matching .txt ground truth")
            continue

        hypothesis = transcribe_handwriting(image_path, model, processor)
        reference = ground_truth_path.read_text().strip()

        raw_cer = character_error_rate(hypothesis, reference)
        norm_cer = character_error_rate(
            normalize_whitespace(hypothesis), normalize_whitespace(reference)
        )
        raw_cers.append(raw_cer)
        normalized_cers.append(norm_cer)

        print(f"\n--- {image_path.name}  (raw CER: {raw_cer:.1%}, normalized: {norm_cer:.1%}) ---")
        print(f"  model: {hypothesis}")
        print(f"  truth: {reference}")

    if raw_cers:
        avg_raw = sum(raw_cers) / len(raw_cers)
        avg_norm = sum(normalized_cers) / len(normalized_cers)
        print(f"\nAverage raw CER over {len(raw_cers)} samples: {avg_raw:.1%}")
        print(f"Average normalized CER (whitespace-insensitive): {avg_norm:.1%}")
        if avg_norm > 0.15:
            print("-> High error rate even after normalizing whitespace. Try prompt tweaks or a larger model before building further.")
        else:
            print("-> Looks usable. Safe to start building the segmentation + pipeline stages.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("paths", nargs="*", type=Path, help="Image file(s) to transcribe")
    parser.add_argument(
        "--eval", type=Path, metavar="DIR",
        help="Directory of images + matching .txt ground-truth files to score",
    )
    parser.add_argument("--model", default=MODEL_ID, help="HuggingFace model id to load")
    parser.add_argument(
        "--device", choices=["cuda", "mps", "cpu"], default=None,
        help="Force a specific backend. Default: auto-detect (CUDA > MPS > CPU).",
    )
    args = parser.parse_args()

    if not args.paths and not args.eval:
        parser.error("Provide one or more image paths, or --eval DIR")

    model, processor = load_model(args.model, args.device)

    if args.eval:
        run_eval(args.eval, model, processor)

    for path in args.paths:
        text = transcribe_handwriting(path, model, processor)
        print(f"\n--- {path.name} ---\n{text}")


if __name__ == "__main__":
    main()
