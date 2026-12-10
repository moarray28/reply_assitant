from pydantic import BaseModel, ConfigDict, Field, ValidationError


class DraftOutput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    response: str = Field(min_length=1, max_length=5000)
    cited_policy_ids: list[str] = Field(min_length=1, max_length=8)


def validate_draft_output(raw_output: str, allowed_policy_ids: set[str]) -> DraftOutput:
    """Validate output shape and reject citations outside retrieved evidence."""
    draft = DraftOutput.model_validate_json(raw_output)
    unknown_ids = set(draft.cited_policy_ids) - allowed_policy_ids
    if unknown_ids:
        raise ValueError("Output cited policy IDs outside the retrieved evidence set.")
    if len(set(draft.cited_policy_ids)) != len(draft.cited_policy_ids):
        raise ValueError("Output contains duplicate policy citations.")
    return draft


__all__ = ["DraftOutput", "ValidationError", "validate_draft_output"]
