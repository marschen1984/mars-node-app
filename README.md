# mars-node-app

A tiny app that runs a single WebSocket endpoint on `$PORT`, configured entirely
through environment variables.

| Variable  | Default | Meaning                            |
|-----------|---------|------------------------------------|
| `UUID`    | —       | required; client identifier        |
| `WS_PATH` | `/ws`   | WebSocket path                     |
| `PORT`    | `3000`  | listen port (the platform sets it) |

Two ways to run it are included:

- `npm start` (`start.js`): renders the config from `config.template.json`, then
  hands the process over to the network core. The core binary is fetched once on
  first start and cached in `bin/`. This is the path most buildpacks use.
- `Dockerfile` / `entrypoint.sh`: the same thing as a container image, for hosts
  that build a Dockerfile.

The process listens on `0.0.0.0:$PORT` with plain HTTP; TLS is terminated in
front of it by the host's reverse proxy. Requests outside the WebSocket path
return `404`, which keeps a `GET /` health check happy.

## Run locally

```
UUID=$(uuidgen) PORT=3000 npm start
```
