# mars-node-app

A tiny container app that runs a single WebSocket endpoint on `$PORT`.

It reads two environment variables at start-up and renders its runtime config
from them, so nothing instance-specific lives in this repository:

| Variable  | Default | Meaning                          |
|-----------|---------|----------------------------------|
| `UUID`    | —       | required; client identifier      |
| `WS_PATH` | `/ws`   | WebSocket path                   |
| `PORT`    | `3000`  | listen port (the platform sets it) |

The process listens on `0.0.0.0:$PORT` with plain HTTP; TLS is terminated in
front of it by the host's reverse proxy. Any request outside the WebSocket path
returns `404`, which keeps the host's `GET /` health check happy.

## Run locally

```
docker build -t mars-node-app .
docker run --rm -p 3000:3000 -e UUID=$(uuidgen) mars-node-app
```
