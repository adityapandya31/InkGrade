# OCR prototype

A standalone script -- not wired into the FastAPI backend -- to test one
thing before building anything further: **is Qwen2-VL good enough at
reading handwritten exam answers to be worth building a pipeline
around?**

## Setup

Auto-detects the best backend: NVIDIA GPU (CUDA) > Apple Silicon GPU (MPS) > CPU.

```bash
cd ocr_prototype
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

**On Apple Silicon (M-series Macs):** this uses PyTorch's MPS backend to
run on your Mac's built-in GPU — no CUDA needed. 16GB of unified memory
(the base config on current MacBook Airs) is enough for the 2B model.
Being fanless, an Air will throttle under sustained heavy load, but
that's not a concern for running inference over a batch of images.

One real risk on MPS: some operations in newer vision-language model
architectures don't have Metal kernels implemented yet, which shows up
as a `NotImplementedError` mentioning `mps`. If you hit that, force CPU
with `--device cpu` (slow but always works) or fall back to a free
Google Colab GPU runtime.

**On other machines:** an NVIDIA GPU with a few GB of VRAM is ideal; CPU
also works via `--device cpu`, just much slower.

## Quick test — just look at the output

```bash
python transcribe.py path/to/a/handwriting/photo.jpg
```

Read the transcription yourself and judge: is this close enough to be
useful with a human reviewing it, or is it too garbled to trust?

## Proper test — measure it

1. Collect 10-20 real handwriting samples (photos of actual exam
   answers, or ask classmates to write out a paragraph).
2. For each image `foo.jpg`, create `foo.txt` with the correct
   transcription, typed by hand. Put both in `samples/`.
3. Run:
   ```bash
   python transcribe.py --eval samples/
   ```

This prints the model's transcription next to the ground truth for each
sample, plus the character error rate (CER) — the percentage of
characters that would need to be inserted, deleted, or substituted to
turn the model's output into the correct answer. Lower is better.

**How to read the average CER:**
- **Under ~10%** — good. A TA skimming the transcription next to the
  original image will barely notice errors. Safe to build the
  segmentation + full pipeline on top of this.
- **10-25%** — usable but rough. Worth trying prompt tweaks (more
  specific instructions, few-shot examples in the prompt) before
  committing further engineering time.
- **Over 25%** — the base model likely isn't reading this handwriting
  well. Consider: a larger Qwen2-VL variant, a dedicated handwriting
  model (e.g. TrOCR fine-tuned on IAM), or fine-tuning on a small
  labeled set from your actual exam scans.

## What this deliberately doesn't do yet

- **Segmentation** — this script assumes you're feeding it an image
  already cropped to one answer. Splitting a full scanned page into
  per-question crops is the next stage, and it's only worth building
  once transcription itself is known to work.
- **Confidence scores** — `AnswerSegment.ocr_confidence` in the backend
  schema exists for this, but Qwen2-VL doesn't expose token-level
  confidence the way a traditional OCR engine does. Worth a design
  decision later: use generation log-probs as a proxy, or leave it
  unpopulated for this model and rely on the CER-informed judgment
  above instead.
