FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock README.md ./
COPY packages ./packages
COPY backend ./backend
COPY ml/artifacts/tfidf_router.pkl ./ml/artifacts/tfidf_router.pkl
RUN uv sync --frozen --no-dev
ENV OPSPILOT_DATABASE_URL=sqlite:////data/opspilot.db \
    OPSPILOT_ARTIFACTS=/app/ml/artifacts \
    OPSPILOT_CORS=http://localhost:3000 \
    PATH="/app/.venv/bin:$PATH"
VOLUME /data
EXPOSE 8000
CMD ["uvicorn", "opspilot.api:app", "--host", "0.0.0.0", "--port", "8000"]
