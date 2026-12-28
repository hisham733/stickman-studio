"""Pillow contact-sheet page composition with one-source-at-a-time decoding."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from PIL import Image, ImageColor, ImageDraw, ImageFont, UnidentifiedImageError

from ...utils.files import ensure_dir, sha256_file
from ..journal import RunJournal
from .errors import ReviewSourceError
from .layout import PagePlan, caption_lines, tile_boxes
from .models import (
    CompositionStats,
    ContactSheetOptions,
    PageArtifact,
    Stage3StillRecord,
)


def _font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def _fit_text(
    draw: ImageDraw.ImageDraw, text: str, font: Any, max_width: int
) -> str:
    if max_width <= 0:
        return ""
    try:
        width = draw.textlength(text, font=font)
    except AttributeError:
        width = len(text) * 7
    if width <= max_width:
        return text
    clipped = text
    while clipped and width > max_width:
        clipped = clipped[:-1]
        candidate = clipped + "…"
        try:
            width = draw.textlength(candidate, font=font)
        except AttributeError:
            width = len(candidate) * 7
    return (clipped + "…") if clipped else ""


def _load_thumbnail(
    record: Stage3StillRecord, options: ContactSheetOptions
) -> Image.Image:
    if not record.source_valid or record.output_path is None:
        raise ReviewSourceError(
            f"cannot compose unavailable Stage 3 job {record.job_id}",
            code="source_unavailable",
        )
    path = Path(record.output_path)
    try:
        with Image.open(path) as source:
            try:
                if source.format == "JPEG" and hasattr(source, "draft"):
                    source.draft(
                        "RGB",
                        (options.tile_width * 2, options.tile_height * 2),
                    )
            except (OSError, ValueError):
                pass
            source.load()
            has_alpha = source.mode in {"RGBA", "LA"} or (
                source.mode == "P" and "transparency" in source.info
            )
            image = source.convert("RGBA" if has_alpha else "RGB")
    except (OSError, UnidentifiedImageError, ValueError) as exc:
        raise ReviewSourceError(
            f"stage 3 still {record.job_id} is not a readable image: {exc}",
            code="source_invalid",
        ) from exc
    try:
        image.thumbnail(
            (options.tile_width, options.tile_height), Image.Resampling.LANCZOS
        )
    except (OSError, ValueError) as exc:
        image.close()
        raise ReviewSourceError(
            f"stage 3 still {record.job_id} could not be thumbnailed: {exc}",
            code="source_invalid",
        ) from exc
    return image


def _compose_page(
    plan: PagePlan,
    options: ContactSheetOptions,
    output_path: Path,
) -> CompositionStats:
    page = Image.new(
        "RGB", (options.page_width, options.page_height), ImageColor.getrgb(options.background)
    )
    draw = ImageDraw.Draw(page)
    title_font = _font(12)
    detail_font = _font(10)
    placeholder_font = _font(15)
    decoded = 0
    composed = 0
    placeholders = 0
    caption_bg = ImageColor.getrgb(options.caption_background)
    caption_fg = ImageColor.getrgb(options.caption_foreground)
    placeholder_fg = ImageColor.getrgb(options.placeholder_foreground)
    try:
        for index_in_page, record in enumerate(plan.records):
            row, column = divmod(index_in_page, options.columns)
            image_box, caption_box = tile_boxes(row, column, options)
            x0, y0, x1, y1 = image_box
            if record.source_valid:
                thumbnail = _load_thumbnail(record, options)
                decoded += 1
                try:
                    paste_x = x0 + (options.tile_width - thumbnail.width) // 2
                    paste_y = y0 + (options.tile_height - thumbnail.height) // 2
                    if thumbnail.mode == "RGBA":
                        page.paste(thumbnail, (paste_x, paste_y), thumbnail)
                    else:
                        page.paste(thumbnail, (paste_x, paste_y))
                    composed += 1
                finally:
                    thumbnail.close()
            else:
                placeholders += 1
                draw.rectangle(image_box, fill=(31, 41, 55))
                label = record.source_status.upper()
                box = draw.textbbox((0, 0), label, font=placeholder_font)
                text_width = box[2] - box[0]
                text_height = box[3] - box[1]
                draw.text(
                    (
                        x0 + (options.tile_width - text_width) // 2,
                        y0 + (options.tile_height - text_height) // 2,
                    ),
                    label,
                    fill=placeholder_fg,
                    font=placeholder_font,
                )
            draw.rectangle(image_box, outline=(55, 65, 81), width=1)
            draw.rectangle(caption_box, fill=caption_bg)
            first, second = caption_lines(record)
            max_text_width = max(0, options.tile_width - 10)
            if options.caption_height >= 30:
                draw.text(
                    (caption_box[0] + 5, caption_box[1] + 4),
                    _fit_text(draw, first, title_font, max_text_width),
                    fill=caption_fg,
                    font=title_font,
                )
            if options.caption_height >= 34:
                draw.text(
                    (caption_box[0] + 5, caption_box[1] + 20),
                    _fit_text(draw, second, detail_font, max_text_width),
                    fill=(156, 163, 175),
                    font=detail_font,
                )
        ensure_dir(output_path.parent)
        if options.image_format == "jpeg":
            page.save(
                output_path,
                format="JPEG",
                quality=options.jpeg_quality,
                optimize=False,
            )
        else:
            page.save(output_path, format="PNG", optimize=False)
    finally:
        page.close()
    return CompositionStats(
        source_images_decoded=decoded,
        source_images_composed=composed,
        placeholder_tiles=placeholders,
        pages_created=1,
    )


def compose_contact_sheet_page(
    plan: PagePlan,
    options: ContactSheetOptions,
    output_path: Path,
    *,
    journal: RunJournal | None = None,
) -> tuple[PageArtifact, CompositionStats]:
    ensure_dir(output_path.parent)
    if journal is None:
        stats = _compose_page(plan, options, output_path)
    else:
        with journal.stage(
            "compose_contact_sheet_page",
            metadata={"page_index": plan.page_index, "tile_count": len(plan.records)},
        ) as span:
            stats = _compose_page(plan, options, output_path)
            span.metadata["images_decoded"] = stats.source_images_decoded
            span.metadata["images_composed"] = stats.source_images_composed
            span.metadata["placeholder_tiles"] = stats.placeholder_tiles
    artifact = PageArtifact(
        page_index=plan.page_index,
        filename=output_path.name,
        path=str(output_path.resolve()),
        width=options.page_width,
        height=options.page_height,
        tile_count=len(plan.records),
        sha256=sha256_file(output_path),
        size_bytes=output_path.stat().st_size,
    )
    return artifact, stats


def compose_contact_sheets(
    pages: tuple[PagePlan, ...],
    options: ContactSheetOptions,
    staging_dir: Path,
    *,
    journal: RunJournal | None = None,
) -> tuple[tuple[PageArtifact, ...], CompositionStats]:
    ensure_dir(staging_dir)
    artifacts: list[PageArtifact] = []
    total_decoded = 0
    total_composed = 0
    total_placeholders = 0
    extension = "jpg" if options.image_format == "jpeg" else "png"
    for plan in pages:
        filename = f"page-{plan.page_index:04d}.{extension}"
        output_path = staging_dir / filename
        artifact, stats = compose_contact_sheet_page(
            plan, options, output_path, journal=journal
        )
        total_decoded += stats.source_images_decoded
        total_composed += stats.source_images_composed
        total_placeholders += stats.placeholder_tiles
        artifacts.append(artifact)
    return tuple(artifacts), CompositionStats(
        source_images_decoded=total_decoded,
        source_images_composed=total_composed,
        placeholder_tiles=total_placeholders,
        pages_created=len(artifacts),
    )
