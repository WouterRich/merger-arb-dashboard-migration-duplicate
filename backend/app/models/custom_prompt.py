"""CustomPrompt model — user-editable prompt templates."""

from datetime import datetime

import sqlalchemy as sa
from sqlmodel import Field, SQLModel


class CustomPrompt(SQLModel, table=True):
    """User-editable prompt template for AI analysis and calendar extraction."""

    __tablename__ = "custom_prompts"

    id: int | None = Field(default=None, primary_key=True)
    prompt_key: str = Field(max_length=50, unique=True, nullable=False)
    prompt_name: str = Field(max_length=200, nullable=False)
    prompt_text: str = Field(sa_type=sa.Text, nullable=False)

    last_updated: datetime | None = Field(
        default=None,
        sa_column=sa.Column(
            "last_updated", sa.DateTime, server_default=sa.func.now(), nullable=False
        ),
    )
