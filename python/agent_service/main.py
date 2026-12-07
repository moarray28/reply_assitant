import hmac
import os
import time
import asyncio
from pathlib import Path
from decimal import Decimal, InvalidOperation
from typing import Annotated

import httpx
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[2] / '.env.local')

app = FastAPI(title="CX Reply Agent", version="1.0.0")


class Policy(BaseModel):
    id: str
    category: str
    title: str
    content: str


class GenerateRequest(BaseModel):
    brand: str = Field(min_length=1, max_length=200)
    customer_message: str = Field(min_length=1, max_length=8000)
    retrieved_context: list[Policy] = Field(max_length=8)
    output_format: str = Field(default="chat", pattern="^(chat|email|phone_script)$")


@app.get("/health")
async def health():
    api_key = os.getenv("OPENROUTER_API_KEY", "")
    return {
        "status": "ok",
        "service": "cx-reply-agent",
        "openRouterConfigured": bool(api_key and not api_key.startswith("your-")),
        "model": os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini"),
    }


@app.post("/generate")
async def generate_reply(
    payload: GenerateRequest,
    internal_token: Annotated[str | None, Header(alias="X-Internal-Token")] = None,
):
    expected_token = os.getenv("AGENT_SERVICE_TOKEN", "")
    if not expected_token or not internal_token or not hmac.compare_digest(internal_token, expected_token):
        raise HTTPException(status_code=401, detail="Unauthorized internal request.")

    api_key = os.getenv("OPENROUTER_API_KEY", "")
    if not api_key or api_key.startswith("your-"):
        raise HTTPException(status_code=503, detail="AI service is not configured. Please draft the response manually.")

    context = "\n".join(
        f"{policy.category} — {policy.title}: {policy.content}"
        for policy in payload.retrieved_context
    )
    if not context:
        raise HTTPException(status_code=400, detail="At least one retrieved policy is required.")

    model = os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini")
    request_body = {
        "model": model,
        "temperature": 0.2,
        "max_tokens": 350,
        "messages": [
            {
                "role": "system",
                "content": (
                    f"You draft customer support content for {payload.brand} in the requested {payload.output_format} format. "
                    "Use only the supplied brand knowledge. Never invent policy or promise an action "
                    "the policy does not support. If the knowledge does not answer the question, "
                    "recommend human verification. Never claim an action has already happened. "
                    "This is an internal sample for an employee. Never say that it was sent."
                ),
            },
            {
                "role": "user",
                "content": f"CUSTOMER MESSAGE:\n{payload.customer_message}\n\nRETRIEVED BRAND KNOWLEDGE WITH SOURCE LABELS:\n{context}\n\nReturn only the {payload.output_format} sample.",
            },
        ],
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-Title": "CX Reply Assistant",
    }
    site_url = os.getenv("OPENROUTER_SITE_URL")
    if site_url:
        headers["HTTP-Referer"] = site_url

    started_at = time.perf_counter()
    response = None
    try:
        # Bound each attempt and the total route duration while allowing slower
        # OpenRouter/model responses. The outer Next.js request deadline is 48s.
        timeout = httpx.Timeout(connect=5.0, read=20.0, write=5.0, pool=5.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            for attempt in range(2):
                try:
                    response = await client.post(
                        "https://openrouter.ai/api/v1/chat/completions",
                        headers=headers,
                        json=request_body,
                    )
                except httpx.TimeoutException as error:
                    if attempt == 1:
                        raise HTTPException(status_code=504, detail="OpenRouter timed out. Please draft the response manually.") from error
                    response = None
                except httpx.HTTPError as error:
                    if attempt == 1:
                        raise HTTPException(status_code=503, detail="Could not connect to OpenRouter. Please draft the response manually.") from error
                    response = None
                if response is not None and (response.status_code < 500 and response.status_code != 429 or attempt == 1):
                    break
                await asyncio.sleep(0.25)
    except HTTPException:
        raise

    if response is None:
        raise HTTPException(status_code=503, detail="AI service is unavailable. Please draft the response manually.")

    if response.is_error:
        reason = f"OpenRouter returned HTTP {response.status_code}."
        try:
            provider_payload = response.json()
            provider_error = provider_payload.get("error") or {}
            provider_message = provider_error.get("message") if isinstance(provider_error, dict) else None
            provider_code = provider_error.get("code") if isinstance(provider_error, dict) else None
            if provider_message:
                reason = f"OpenRouter returned HTTP {response.status_code}: {str(provider_message)[:240]}"
            if provider_code:
                reason += f" (code {str(provider_code)[:60]})"
        except (ValueError, TypeError):
            pass
        raise HTTPException(status_code=502, detail=reason)
    try:
        reply = response.json()["choices"][0]["message"]["content"]
    except (ValueError, KeyError, IndexError, TypeError) as error:
        raise HTTPException(status_code=502, detail="AI provider returned invalid output.") from error
    if not isinstance(reply, str) or not reply.strip():
        raise HTTPException(status_code=502, detail="AI provider returned an empty reply.")

    elapsed_ms = int((time.perf_counter() - started_at) * 1000)
    usage = response.json().get("usage") or {}
    prompt_tokens = usage.get("prompt_tokens")
    completion_tokens = usage.get("completion_tokens")
    estimated_cost = None
    input_rate = os.getenv("OPENROUTER_INPUT_COST_PER_MILLION")
    output_rate = os.getenv("OPENROUTER_OUTPUT_COST_PER_MILLION")
    if input_rate is not None and output_rate is not None and isinstance(prompt_tokens, int) and isinstance(completion_tokens, int):
        try:
            input_cost = Decimal(input_rate)
            output_cost = Decimal(output_rate)
            if not input_cost.is_finite() or not output_cost.is_finite() or input_cost < 0 or output_cost < 0:
                raise InvalidOperation
            estimated_cost = float(
                (Decimal(prompt_tokens) * input_cost + Decimal(completion_tokens) * output_cost)
                / Decimal(1_000_000)
            )
        except InvalidOperation:
            estimated_cost = None
    return {
        "suggestedResponse": reply.strip(),
        "model": model,
        "latencyMs": elapsed_ms,
        "promptTokens": prompt_tokens,
        "completionTokens": completion_tokens,
        "estimatedCostUsd": estimated_cost,
    }
