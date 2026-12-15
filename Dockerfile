FROM node:26-bookworm-slim AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY web/ .
CMD ["npm","run","dev","--","--host","0.0.0.0"]

FROM python:3.14-slim AS api
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ app/
COPY migrations/ migrations/
COPY samples/ samples/
COPY alembic.ini .
CMD ["sh","-c","alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8765 --no-access-log"]
