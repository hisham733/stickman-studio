"""Exceptions for the opt-in Stage 4 contact sheets and visual review."""

from __future__ import annotations


class ReviewError(RuntimeError):
    code = "review_error"

    def __init__(self, message: str, *, code: str | None = None) -> None:
        super().__init__(message)
        if code is not None:
            self.code = code


class ReviewSourceError(ReviewError):
    code = "review_source_error"


class ReviewWorkspaceError(ReviewError):
    code = "review_workspace_error"


class ReviewLedgerError(ReviewError):
    code = "review_ledger_error"


class ReviewCacheError(ReviewError):
    code = "review_cache_error"


class ContactSheetError(ReviewError):
    code = "contact_sheet_error"


class ReviewActionError(ReviewError):
    code = "review_action_error"
