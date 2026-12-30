# Deployment

BrainTornado is a set of static files. The server only delivers them; documents stay on the device of the
user. An installation therefore needs no database, no volumes and no backup.

- [Which way to choose](#which-way-to-choose)
- [What to know first](#what-to-know-first)
- [Docker](#docker)
- [Docker Compose](#docker-compose)
- [Kubernetes](#kubernetes)
- [Any web host](#any-web-host)
- [The image](#the-image)

## Which way to choose

| You have                         | Use                                                    |
| -------------------------------- | ------------------------------------------------------ |
| Docker on your own computer      | [Docker](#docker) or [Docker Compose](#docker-compose) |
| A server with Docker and Traefik | [Docker Compose with Traefik](#behind-traefik)         |
| A Kubernetes cluster             | [Kubernetes](#kubernetes)                              |
| Web space, or a web server       | [Any web host](#any-web-host)                          |

The image is [russlank/brain-tornado](https://hub.docker.com/r/russlank/brain-tornado) on Docker Hub. **The
first version there is 0.2.0.** Until it is published, [build the image yourself](#built-from-the-source).

## What to know first

- **Use HTTPS** as soon as other computers open the page. Browsers offer
  [recovery after a crash](../README.md#files) only on HTTPS pages and localhost.
- **There is no login.** Everybody who reaches the address can use the application, but nobody can see the
  documents of others. If only some people should open it, let your proxy ask for a password.

## Docker

```sh
docker run -d --name brain-tornado -p 127.0.0.1:8080:8080 russlank/brain-tornado:0.2.0
```

Open <http://localhost:8080>. `127.0.0.1` means that only this computer reaches it.

## Docker Compose

The files are in [deploy/compose](../deploy/compose). They add what a lasting installation should have: a
restart after a reboot, a read-only file system, limits for memory and logs.

```sh
cd deploy/compose
cp .env.example .env
docker compose up -d
```

All settings are in `.env`, and the file explains each. To upgrade or to go back, change
`BRAIN_TORNADO_VERSION` and run `docker compose up -d` again.

### Behind Traefik

This is for a server on which Traefik already runs. In `.env`, remove the `#` before these lines and set
your host name:

```sh
COMPOSE_FILE=compose.yaml:compose.traefik.yaml
BRAIN_TORNADO_HOST=ideas.example.com
```

The names of the network, the entry point and the certificate resolver have to be those of your Traefik.
The application then has no port of its own.

### Built from the source

```sh
COMPOSE_FILE=compose.yaml:compose.build.yaml
BRAIN_TORNADO_IMAGE=brain-tornado
BRAIN_TORNADO_VERSION=local
```

With these lines in `.env`, `docker compose up -d --build` builds the image from your checkout.

## Kubernetes

The example uses [Kustomize](https://kustomize.io), which is part of `kubectl`:

```text
deploy/kubernetes/
├── base/                 what is the same everywhere
└── overlays/example/     one installation: host name, version, certificate
```

```mermaid
flowchart LR
    Browser -->|HTTPS| Ingress[Ingress<br/>your host name]
    Ingress --> Service[Service]
    Service --> Pod["Pod<br/>nginx with the files"]
    Pod -.->|blocked by the network policy| Out[Other servers]
```

1. Copy `overlays/example` and change the places marked with `<-` in its `kustomization.yaml`: the host name,
   the version, the ingress controller and the issuer of the certificate. The example fits
   [k3s](https://k3s.io) with [cert-manager](https://cert-manager.io).
2. Look at the result with `kubectl kustomize .`
3. Check with `kubectl config current-context` that you are in the right cluster, then install it:

   ```sh
   kubectl apply -k .
   kubectl -n brain-tornado rollout status deployment/brain-tornado
   ```

To upgrade or to go back, change `newTag` and apply again. `kubectl delete -k .` removes everything,
including the namespace.

The pod meets the strictest security profile of Kubernetes, `restricted`. The number of replicas can be raised
freely, because the pods share nothing.

## Any web host

Download `brain-tornado-app-<version>.tar.gz` from the
[releases](https://github.com/russlank/brain-tornado/releases), unpack it and copy the content of the folder. It
works from any path. Two rules are worth setting:

| Path       | Header                                               | Why                                                    |
| ---------- | ---------------------------------------------------- | ------------------------------------------------------ |
| `/assets/` | `Cache-Control: public, max-age=31536000, immutable` | The names contain a hash, so the content never changes |
| the rest   | `Cache-Control: no-cache`                            | The browser then notices a new version                 |

[deploy/docker/nginx.conf](../deploy/docker/nginx.conf) does this for nginx. It also has a Content Security
Policy that forbids the page to load or run anything from elsewhere.

## The image

- The files are built with Node.js and delivered by nginx on Alpine Linux, on port 8080. Node.js is not in the
  finished image.
- It runs as user 101, without root rights, and works with a read-only file system if `/tmp` can be written.
- `/healthz` answers `ok` for health checks.
- It is made for `linux/amd64` and `linux/arm64`. The second one has not been tried on real ARM hardware.

`npm run test:image` builds the image, starts it with the Compose example and runs the browser tests of the
application against it.
