"""API endpoints for Multi-Agent Career Copilot (JSON and live SSE trace stream)."""

import json

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.agents.career_copilot import run_career_copilot, stream_career_copilot
from app.db.database import get_db
from app.db.models import Job, User
from app.schemas.copilot import CopilotRequest, CopilotResponse

router = APIRouter(prefix="/api/ai/copilot", tags=["multi-agent-copilot"])


@router.post("", response_model=CopilotResponse)
async def execute_career_copilot(
    payload: CopilotRequest,
    db: AsyncSession = Depends(get_db),
) -> CopilotResponse:
    try:
        result = await run_career_copilot(
            db,
            user_id=payload.user_id,
            job_id=payload.job_id,
            goal=payload.goal,
            max_retries=payload.max_retries,
            simulate_ungrounded_first_draft=payload.simulate_ungrounded_first_draft,
        )
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return CopilotResponse(**result)


@router.post("/stream")
async def stream_career_copilot_events(
    payload: CopilotRequest,
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    """Stream step-by-step agent execution traces using Server-Sent Events (SSE)."""
    if not await db.get(User, payload.user_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if not await db.get(Job, payload.job_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    async def _event_generator():
        async for event_type, data in stream_career_copilot(
            db,
            user_id=payload.user_id,
            job_id=payload.job_id,
            goal=payload.goal,
            max_retries=payload.max_retries,
            simulate_ungrounded_first_draft=payload.simulate_ungrounded_first_draft,
        ):
            yield f"event: {event_type}\ndata: {json.dumps(data)}\n\n"

    return StreamingResponse(
        _event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
